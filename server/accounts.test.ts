import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createApp } from "./app.ts";
import { connectDatabase } from "./db/database.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");

const { db, pool } = connectDatabase(databaseUrl);
const server = createServer();
const inbox: { to: string; subject: string; link: string }[] = [];
let origin: string;
let loginAllowance = true;

before(async () => {
  await migrate(db, { migrationsFolder: "server/migrations" });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = `http://127.0.0.1:${address.port}`;
  server.on("request", createApp({
    db,
    origin,
    authSecret: "stay-test-secret-for-http-tests-only-2026",
    sendEmail: async (email) => { inbox.push(email); },
    checkAuthLimit: async () => ({ success: loginAllowance, reset: Date.now() + 30_000 }),
  }));
});

after(async () => {
  if (server.listening) {
    server.close();
    await once(server, "close");
  }
  await pool.end();
});

function post(path: string, body: object, cookie?: string) {
  return fetch(`${origin}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin, ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify(body),
  });
}

function session(cookie: string) {
  return fetch(`${origin}/api/session`, { headers: { Cookie: cookie } });
}

async function signUp() {
  const credentials = { email: `${randomUUID()}@example.com`, password: "a-stay-test-password-42" };
  const response = await post("/api/auth/sign-up/email", { ...credentials, name: "Anita", callbackURL: "/sign-in?verified=1" });
  assert.equal(response.status, 200);
  const verification = inbox.find((message) => message.to === credentials.email);
  assert.ok(verification, "Guest receives a verification email");
  return { credentials, verification };
}

test("a Guest verifies their email, signs in with a session cookie, and signs out", async () => {
  const { credentials, verification } = await signUp();
  const unverified = await post("/api/auth/sign-in/email", credentials);
  assert.equal(unverified.status, 403);
  assert.equal(unverified.headers.get("set-cookie"), null);

  const confirmation = await fetch(verification.link, { redirect: "manual" });
  assert.equal(confirmation.status, 302);
  assert.equal(new URL(confirmation.headers.get("location") ?? "", origin).pathname, "/sign-in");

  const signedIn = await post("/api/auth/sign-in/email", credentials);
  assert.equal(signedIn.status, 200);
  const setCookie = signedIn.headers.getSetCookie().find((header) => header.includes("session_token="));
  assert.ok(setCookie);
  assert.match(setCookie, /HttpOnly/i);
  const cookie = setCookie.split(";", 1)[0];
  const account = await session(cookie);
  assert.deepEqual(await account.json(), { name: "Anita", email: credentials.email, role: "guest" });

  assert.equal((await post("/api/auth/sign-out", {}, cookie)).status, 200);
  assert.equal((await session(cookie)).status, 401);
});

test("a Guest can reset their password using a single-use email link", async () => {
  const { credentials, verification } = await signUp();
  await fetch(verification.link, { redirect: "manual" });
  const signedIn = await post("/api/auth/sign-in/email", credentials);
  const cookie = signedIn.headers.getSetCookie()[0]?.split(";", 1)[0];
  assert.ok(cookie);

  const requested = await post("/api/auth/request-password-reset", { email: credentials.email, redirectTo: "/reset-password" });
  assert.equal(requested.status, 200);
  const resetMessage = inbox.find((message) => message.to === credentials.email && message.subject === "Reset your Stay password");
  assert.ok(resetMessage);
  const emailRedirect = await fetch(resetMessage.link, { redirect: "manual" });
  const resetPage = new URL(emailRedirect.headers.get("location") ?? "", origin);
  assert.equal(resetPage.pathname, "/reset-password");
  const token = resetPage.searchParams.get("token");
  assert.ok(token);

  const newPassword = "a-new-stay-test-password-101";
  assert.equal((await post("/api/auth/reset-password", { token, newPassword })).status, 200);
  assert.equal((await session(cookie)).status, 401);
  assert.equal((await post("/api/auth/reset-password", { token, newPassword })).status, 400);
  assert.equal((await post("/api/auth/sign-in/email", credentials)).status, 401);
  assert.equal((await post("/api/auth/sign-in/email", { ...credentials, password: newPassword })).status, 200);
});

test("a rate-limited sign-in returns a safe retry response", async () => {
  loginAllowance = false;
  try {
    const response = await post("/api/auth/sign-in/email", { email: "guest@example.com", password: "a-test-password-123" });
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get("retry-after")) > 0);
    assert.deepEqual(await response.json(), { message: "Too many attempts. Please try again shortly." });
  } finally {
    loginAllowance = true;
  }
});

test("a verified Guest needs a private grant before accessing Site Admin features", async () => {
  const { credentials, verification } = await signUp();
  await fetch(verification.link, { redirect: "manual" });
  const signedIn = await post("/api/auth/sign-in/email", credentials);
  const cookie = signedIn.headers.getSetCookie()[0]?.split(";", 1)[0];
  assert.ok(cookie);
  const adminAccess = () => fetch(`${origin}/api/admin/access`, { headers: { Cookie: cookie } });

  assert.equal((await adminAccess()).status, 403);
  assert.equal((await post("/api/auth/update-user", { role: "site-admin" }, cookie)).status, 404);
  assert.equal((await adminAccess()).status, 403);

  await promisify(execFile)(process.execPath, ["server/grant-admin.ts", credentials.email], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });
  assert.equal((await adminAccess()).status, 204);
});

test("sign-up rejects an invalid name before sending verification email", async () => {
  const email = `${randomUUID()}@example.com`;
  const response = await post("/api/auth/sign-up/email", { email, name: "   ", password: "a-valid-test-password" });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).message, "Enter your name.");
  assert.ok(!inbox.some((message) => message.to === email));
});

test("unsupported OPTIONS requests use the API not-found response", async () => {
  for (const path of ["/api/auth/sign-in/email", "/api/session", "/api/admin/access"]) {
    const response = await fetch(`${origin}${path}`, { method: "OPTIONS" });
    assert.equal(response.status, 404, path);
    assert.deepEqual(await response.json(), { message: "Page not found." });
  }
});
