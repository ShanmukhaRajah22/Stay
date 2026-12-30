import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { bookingTestClock, startStayTestSite } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
let site: Awaited<ReturnType<typeof startStayTestSite>>;
let admin: string;
let guest: string;
let anotherGuest: string;

before(async () => {
  site = await startStayTestSite(databaseUrl, { now: bookingTestClock });
  admin = await site.signIn(true);
  guest = await site.signIn();
  anotherGuest = await site.signIn();
});
after(async () => { await site?.close(); });

function bookingInput(roomTypeId: string) {
  return { checkoutId: randomUUID(), roomTypeId, checkIn: "2030-01-12", checkOut: "2030-01-14", partySize: 2, expectedNightlyRatePaise: 375050 };
}

test("a confirmed booking permits one public review before check-in and does not publish account details", async () => {
  const { hotelId, roomTypeId } = await site.publishHotel(admin);
  const path = `/api/listings/${hotelId}/reviews`;
  const initial = await site.api(path);
  assert.equal(initial.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await initial.json(), { count: 0, average: null, entries: [], viewer: "sign-in" });
  const review = { rating: 5, comment: "Peaceful stay and a comfortable room." };
  assert.equal((await site.api(path, "POST", undefined, review)).status, 401);
  assert.equal((await site.api(path, "POST", anotherGuest, review)).status, 403);
  assert.equal((await site.api("/api/bookings", "POST", guest, bookingInput(roomTypeId))).status, 201);
  assert.equal((await (await site.api(path, "GET", guest)).json()).viewer, "eligible");
  assert.equal((await site.api(path, "POST", guest, { ...review, rating: 6 })).status, 422);
  assert.equal((await site.api(path, "POST", guest, { ...review, comment: "Great\0stay" })).status, 422);
  const parallel = await Promise.all([site.api(path, "POST", guest, review), site.api(path, "POST", guest, review)]);
  assert.deepEqual(parallel.map(({ status }) => status).sort(), [201, 409]);
  const published = await (await site.api(path)).json();
  assert.equal(published.count, 1);
  assert.equal(published.average, 5);
  assert.equal(published.entries.length, 1);
  assert.deepEqual(Object.keys(published.entries[0]).sort(), ["comment", "date", "id", "rating", "sample"]);
  assert.equal(published.entries[0].comment, review.comment);
  assert.equal(published.entries[0].sample, false);
  assert.equal((await (await site.api(path, "GET", guest)).json()).viewer, "reviewed");
});

test("a cancelled booking cannot be reviewed and archived listings do not expose reviews", async () => {
  const { hotelId, roomTypeId } = await site.publishHotel(admin);
  const reserved = await site.api("/api/bookings", "POST", guest, bookingInput(roomTypeId));
  assert.equal(reserved.status, 201);
  const path = `/api/listings/${hotelId}/reviews`;
  const otherBooking = await site.api("/api/bookings", "POST", anotherGuest, bookingInput(roomTypeId));
  assert.equal(otherBooking.status, 201);
  const review = { rating: 4, comment: "Easy to book." };
  assert.equal((await site.api(path, "POST", guest, review)).status, 201);
  assert.equal((await (await site.api(path)).json()).count, 1);

  const { id } = await reserved.json();
  assert.equal((await site.api(`/api/bookings/${id}/cancel`, "POST", guest)).status, 200);
  const { id: otherId } = await otherBooking.json();
  assert.equal((await site.api(`/api/bookings/${otherId}/cancel`, "POST", anotherGuest)).status, 200);
  assert.deepEqual(await (await site.api(path)).json(), { count: 0, average: null, entries: [], viewer: "sign-in" });
  assert.equal((await site.api(path, "POST", anotherGuest, review)).status, 403);
  assert.equal((await site.api(`/api/admin/listings/${hotelId}/archive`, "POST", admin)).status, 204);
  assert.equal((await site.api(path)).status, 404);
});
