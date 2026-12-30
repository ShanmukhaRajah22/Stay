import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { bookingTestClock, startStayTestSite } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
let site: Awaited<ReturnType<typeof startStayTestSite>>;
let admin: string;
let guest: string;
const deliveries: { to: string; subject: string; text: string; savedStatus?: string }[] = [];
const logs: Record<string, unknown>[] = [];
const reports: Record<string, unknown>[] = [];
let deliveryError: string | undefined;

before(async () => {
  site = await startStayTestSite(databaseUrl, {
    now: bookingTestClock,
    diagnostics: { writeLog: (record) => logs.push(record), reportError: (report) => reports.push(report) },
    sendBookingEmail: async (email) => {
      if (deliveryError) throw new Error(deliveryError);
      const link = email.text.match(/\/bookings\/([0-9a-f-]+)/)?.[0];
      assert.ok(link, "The notice links to the Booking");
      // A different HTTP connection confirms the state is committed before delivery starts.
      const response = await site.api(`/api${link}`, "GET", guest);
      const { status } = await response.json();
      deliveries.push({ ...email, savedStatus: status });
    },
  });
  admin = await site.signIn(true);
  guest = await site.signIn();
});

test("email failure leaves confirmation and cancellation saved and records safe diagnostics", async () => {
  const { roomTypeId } = await site.publishHotel(admin);
  const { email } = await (await site.api("/api/session", "GET", guest)).json();
  const providerDetail = "private-provider-response";
  deliveryError = `${providerDetail} for ${email}`;
  try {
    const reserved = await site.api("/api/bookings", "POST", guest, checkout(roomTypeId));
    assert.equal(reserved.status, 201);
    const { id } = await reserved.json();
    assert.equal((await (await site.api(`/api/bookings/${id}`, "GET", guest)).json()).status, "confirmed");

    const cancelled = await site.api(`/api/bookings/${id}/cancel`, "POST", guest);
    assert.equal(cancelled.status, 200);
    assert.equal((await (await site.api(`/api/bookings/${id}`, "GET", guest)).json()).status, "cancelled");

    for (const [response, status] of [[reserved, "confirmed"], [cancelled, "cancelled"]] as const) {
      const requestId = response.headers.get("x-request-id");
      assert.ok(requestId, "The response has a request ID");
      for (const entries of [logs, reports]) {
        const failure: Record<string, unknown> | undefined = entries.find((event) =>
          event.event === "booking.email.failed" && event.requestId === requestId);
        assert.ok(failure);
        assert.equal(failure.bookingStatus, status);
        assert.ok(!JSON.stringify(failure).includes(id));
      }
    }
    const diagnostics = JSON.stringify({ logs, reports });
    assert.ok(!diagnostics.includes(providerDetail));
    assert.ok(!diagnostics.includes(email));
  } finally {
    deliveryError = undefined;
  }
});

after(async () => { await site?.close(); });

function checkout(roomTypeId: string) {
  return {
    roomTypeId, checkoutId: randomUUID(), checkIn: "2030-01-12", checkOut: "2030-01-14",
    partySize: 2, expectedNightlyRatePaise: 375050,
  };
}

test("confirmation and cancellation send one email each after the Booking is saved", async () => {
  const { roomTypeId } = await site.publishHotel(admin);
  const { email } = await (await site.api("/api/session", "GET", guest)).json();
  const input = checkout(roomTypeId);
  const attempts = await Promise.all([
    site.api("/api/bookings", "POST", guest, input),
    site.api("/api/bookings", "POST", guest, input),
  ]);
  assert.deepEqual(attempts.map((response) => response.status).sort(), [200, 201]);
  const { id } = await attempts[0].json();
  assert.deepEqual(deliveries.map(({ to, subject, savedStatus }) => ({ to, subject, savedStatus })), [
    { to: email, subject: "Your Stay booking is confirmed", savedStatus: "confirmed" },
  ]);
  assert.match(deliveries[0].text, /Mandovi Rooms/);
  assert.match(deliveries[0].text, /Check-in: 2030-01-12/);
  assert.ok(deliveries[0].text.includes(`${site.origin}/bookings/${id}`));

  const cancellations = await Promise.all([
    site.api(`/api/bookings/${id}/cancel`, "POST", guest),
    site.api(`/api/bookings/${id}/cancel`, "POST", guest),
  ]);
  assert.deepEqual(cancellations.map((response) => response.status), [200, 200]);
  assert.deepEqual(deliveries.slice(1).map(({ to, subject, savedStatus }) => ({ to, subject, savedStatus })), [
    { to: email, subject: "Your Stay booking was cancelled", savedStatus: "cancelled" },
  ]);
});
