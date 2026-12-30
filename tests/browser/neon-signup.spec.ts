import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { NEON_AUTH_SESSION_COOKIE_NAME } from "@neon/auth/server";
import { expect, test } from "@playwright/test";
import { startStayTestSite } from "../stay-test-site.ts";

test("verifying a signup code signs the guest in and returns them to bookings", async ({ page }) => {
  const databaseUrl = process.env.TEST_DATABASE_URL;
  assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
  const now = new Date().toISOString();
  const user = {
    id: randomUUID(), name: "Anita", email: `${randomUUID()}@example.com`, emailVerified: true, createdAt: now, updatedAt: now,
  };
  const token = "test-verified-session";
  const cookie = `${NEON_AUTH_SESSION_COOKIE_NAME}=${token}`;
  const session = { userId: user.id, createdAt: now, updatedAt: now, expiresAt: new Date(Date.now() + 3600000).toISOString() };
  const provider = createServer((request, response) => {
    response.setHeader("Content-Type", "application/json");
    if (request.url === "/auth/sign-up/email") {
      response.end(JSON.stringify({ token: null, user: { ...user, emailVerified: false } }));
    } else if (request.url === "/auth/email-otp/verify-email") {
      response.setHeader("Set-Cookie", `${cookie}; Path=/; HttpOnly; Secure; SameSite=Lax`);
      response.end(JSON.stringify({ status: true, token, user }));
    } else if (request.url === "/auth/get-session") {
      const signedIn = request.headers.cookie?.split("; ").includes(cookie);
      response.end(JSON.stringify(signedIn ? { session, user } : null));
    } else {
      response.writeHead(404).end("{}");
    }
  }).listen(0, "127.0.0.1");
  await once(provider, "listening");
  const address = provider.address();
  assert.ok(address && typeof address !== "string");

  let site: Awaited<ReturnType<typeof startStayTestSite>> | undefined;
  try {
    site = await startStayTestSite(databaseUrl, {
      clientDirectory: resolve("client/dist"),
      neonAuth: { baseUrl: `http://127.0.0.1:${address.port}/auth`, cookieSecret: "stay-managed-auth-test-cookie-secret" },
    });
    await page.goto(`${site.origin}/sign-up?next=%2Fbookings`);
    await page.getByLabel("Name", { exact: true }).fill(user.name);
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill("stay-test-password");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();
    await page.getByLabel("Email", { exact: true }).fill(user.email);
    await page.getByLabel("Verification code").fill("123456");
    await page.getByRole("button", { name: "Verify email" }).click();

    await expect(page).toHaveURL(`${site.origin}/bookings`);
    await expect(page.getByRole("heading", { name: "My bookings" })).toBeVisible();
    await page.goto(`${site.origin}/account`);
    await expect(page.getByText(user.email, { exact: true })).toBeVisible();
  } finally {
    try {
      await site?.close();
    } finally {
      await new Promise<void>((resolve, reject) => provider.close((error) => error ? reject(error) : resolve()));
    }
  }
});
