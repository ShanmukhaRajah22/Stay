import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { startStayTestSite } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");

test("managed auth uses the provider session and keeps Stay's authorization separate", async () => {
  const identity = { id: randomUUID(), name: "Managed Guest", email: `${randomUUID()}@example.com`, emailVerified: true, role: "admin" };
  const cookie = `${NEON_AUTH_SESSION_COOKIE_NAME}=managed-test-session`;
  let signedIn = true;
  let forwardedVerification: unknown;
  const provider = createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    if (request.url === "/auth/get-session") {
      const session = signedIn && request.headers.cookie === cookie ? { session: { userId: identity.id }, user: identity } : null;
      response.end(JSON.stringify(session));
      return;
    }
    if (request.url === "/auth/email-otp/verify-email") {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      forwardedVerification = JSON.parse(Buffer.concat(chunks).toString());
      response.end(JSON.stringify({ status: true, token: null, user: identity }));
      return;
    }
    response.statusCode = 404;
    response.end("{}");
  }).listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  let site: Awaited<ReturnType<typeof startStayTestSite>> | undefined;
  try {
    site = await startStayTestSite(databaseUrl, {
      neonAuth: { baseUrl: `http://127.0.0.1:${address.port}/auth`, cookieSecret: "stay-managed-auth-test-cookie-secret" },
    });
    assert.deepEqual(await (await site.api("/api/auth/config")).json(), { verification: "code" });
    assert.equal((await site.api("/api/session")).status, 401);
    const session = await site.api("/api/session", "GET", cookie);
    assert.equal(session.status, 200);
    assert.deepEqual(await session.json(), { name: identity.name, email: identity.email, role: "guest" });
    assert.equal((await site.api("/api/admin/access", "GET", cookie)).status, 403);
    assert.equal((await site.api("/api/bookings", "GET", cookie)).status, 200);

    const verificationPath = "/api/auth/email-otp/verify-email";
    assert.equal((await site.api(verificationPath, "POST", undefined, { email: identity.email, otp: "bad" })).status, 400);
    assert.equal(forwardedVerification, undefined);
    const payload = { email: identity.email, otp: "123456" };
    assert.equal((await site.api(verificationPath, "POST", undefined, payload)).status, 200);
    assert.deepEqual(forwardedVerification, payload);

    signedIn = false;
    assert.equal((await site.api("/api/session", "GET", cookie)).status, 401);
  } finally {
    await site?.close();
    await new Promise<void>((resolve, reject) => provider.close((error) => error ? reject(error) : resolve()));
  }
});
