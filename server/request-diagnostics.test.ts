import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import type { RequestLog } from "./http/request-diagnostics.ts";
import { createSentryReporter } from "./integrations/sentry.ts";
import { startStayTestSite } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");

test("request logs and Sentry correlate an unexpected error without recording request or provider details", async () => {
  const envelopes: string[] = [];
  const receiver = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      envelopes.push(Buffer.concat(chunks).toString("utf8"));
      response.writeHead(200, { "Content-Type": "application/json" }).end("{}");
    });
  });
  receiver.listen(0, "127.0.0.1");
  await once(receiver, "listening");
  const address = receiver.address();
  assert.ok(address && typeof address !== "string");
  const sentry = createSentryReporter(`http://fixturepublickey@127.0.0.1:${address.port}/1`, "test");
  let site: Awaited<ReturnType<typeof startStayTestSite>> | undefined;
  const logs: RequestLog[] = [];
  const privateValue = "private-guest@example.test";
  try {
    site = await startStayTestSite(databaseUrl, {
      diagnostics: { writeLog: (record) => logs.push(record), reportError: sentry.reportError },
      listingImages: { preview() { throw new TypeError(`Provider response contains ${privateValue}`); } },
    });
    const admin = await site.signIn(true);
    const { hotelId } = await site.publishHotel(admin);
    const listing = await (await site.api(`/api/admin/listings/${hotelId}`, "GET", admin)).json();
    const photoId = listing.photos[0].id;
    const path = `/api/admin/listings/${hotelId}/photos/${photoId}/preview`;
    const suppliedId = "outside-request-id";
    const resetToken = "reset-token-fixture";

    const missing = await site.api(`/api/unknown/${encodeURIComponent(privateValue)}`);
    assert.equal(missing.status, 404);
    const bookings = await site.api("/API/BOOKINGS", "GET", admin);
    assert.equal(bookings.status, 200);
    const reset = await fetch(`${site.origin}/api/auth/reset-password/${resetToken}`, { redirect: "manual" });
    const malformed = await site.api("/api/bookings/%ZZ", "GET", admin);
    assert.equal(malformed.status, 400);
    const failure = await fetch(`${site.origin}${path}?private=${encodeURIComponent(privateValue)}`, {
      headers: { Cookie: admin, Authorization: "Bearer private-test-token", "X-Request-Id": suppliedId },
    });
    assert.equal(failure.status, 500);
    assert.deepEqual(await failure.json(), { message: "Something went wrong. Please try again shortly." });
    const requestId = failure.headers.get("x-request-id");
    assert.match(requestId ?? "", /^[0-9a-f-]{36}$/);
    const completed = logs.find((log) => log.event === "request.completed" && log.requestId === requestId);
    assert.ok(completed?.event === "request.completed");
    assert.equal(completed.status, 500);
    assert.ok(completed.durationMs >= 0);
    const route = "/api/admin/listings/:id/photos/:photoId/preview";
    assert.equal(completed.route, route);
    assert.ok(logs.some((log) => log.event === "request.completed" && log.requestId === missing.headers.get("x-request-id") && log.status === 404));
    assert.ok(logs.some((log) => log.event === "request.completed" && log.requestId === bookings.headers.get("x-request-id") && log.route === "/api/bookings"));
    assert.ok(logs.some((log) => log.event === "request.completed" && log.requestId === reset.headers.get("x-request-id") && log.route === "/api/auth/reset-password/:token"));
    assert.ok(logs.some((log) => log.event === "request.failed" && log.requestId === requestId));

    assert.equal(await sentry.close(), true);
    assert.equal(envelopes.length, 1);
    const payload = JSON.parse(envelopes[0].trim().split("\n").at(-1) ?? "{}");
    assert.equal(payload.tags.route, route);
    assert.equal(payload.tags.stay_event, "request.failed");
    assert.equal(payload.tags.reason, "type-error");
    assert.equal(payload.extra.requestId, requestId);
    const diagnostics = JSON.stringify(logs) + envelopes.join("");
    for (const value of [privateValue, encodeURIComponent(privateValue), photoId, admin, suppliedId, resetToken, "private-test-token"]) {
      assert.ok(!diagnostics.includes(value));
    }
  } finally {
    await site?.close();
    await sentry.close();
    await new Promise<void>((resolve) => receiver.close(() => resolve()));
  }
});
