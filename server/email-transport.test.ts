import assert from "node:assert/strict";
import { test } from "node:test";
import { readAppEnvironment } from "./env.ts";
import { createEmailSender, EmailDeliveryError } from "./integrations/email.ts";

test("a Resend rejection exposes only a failure category even with provider debugging enabled", async (t) => {
  const oldDebug = process.env.RESEND_DEBUG;
  process.env.RESEND_DEBUG = "true";
  t.after(() => {
    if (oldDebug === undefined) delete process.env.RESEND_DEBUG;
    else process.env.RESEND_DEBUG = oldDebug;
  });
  const consoleError = t.mock.method(console, "error", () => {});
  const recipient = "guest-fixture@example.test";
  const outbound = t.mock.method(globalThis, "fetch", async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({ name: "validation_error", statusCode: 422, message: `Provider error for ${recipient}` }, { status: 422 }));
  const send = createEmailSender("fixture-email-key", "Stay <bookings@example.test>");

  await assert.rejects(send({ to: recipient, subject: "Booking confirmed", text: "Fixture", idempotencyKey: "booking-confirmed/fixture" }),
    (error: unknown) => error instanceof EmailDeliveryError && error.reason === "rejected" && !error.message.includes(recipient));
  assert.equal(consoleError.mock.callCount(), 0);
  const [address, options] = outbound.mock.calls[0].arguments;
  const headers = new Headers(options?.headers);
  assert.equal(address, "https://api.resend.com/emails");
  assert.equal(options?.method, "POST");
  assert.equal(headers.get("Authorization"), "Bearer fixture-email-key");
  assert.equal(headers.get("Idempotency-Key"), "booking-confirmed/fixture");
  assert.deepEqual(JSON.parse(String(options?.body)), {
    from: "Stay <bookings@example.test>", to: [recipient], subject: "Booking confirmed", text: "Fixture",
  });
});

test("invalid Sentry public keys are rejected before the SDK can log the supplied value", () => {
  const environment = {
    DATABASE_URL: "postgresql://localhost/stay",
    APP_ORIGIN: "http://127.0.0.1:5173",
    BETTER_AUTH_SECRET: "fixture-secret-used-for-env-validation",
    SENTRY_DSN: "https://invalid-fixture-key@example.test/1",
  };
  assert.throws(() => readAppEnvironment(environment), (error: unknown) =>
    error instanceof Error && error.message.includes("SENTRY_DSN") && !error.message.includes(environment.SENTRY_DSN));
});
