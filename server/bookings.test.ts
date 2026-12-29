import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { bookingTestClock, startStayTestSite } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
let site: Awaited<ReturnType<typeof startStayTestSite>>;
let adminCookie: string;
let firstGuest: string;
let secondGuest: string;
let currentTime = bookingTestClock();

before(async () => {
  site = await startStayTestSite(databaseUrl, { now: () => currentTime });
  adminCookie = await site.signIn(true);
  firstGuest = await site.signIn();
  secondGuest = await site.signIn();
});

after(async () => { await site?.close(); });

function reservation(roomTypeId: string, overrides: object = {}) {
  return {
    checkoutId: randomUUID(), roomTypeId, checkIn: "2030-01-12", checkOut: "2030-01-14", partySize: 2,
    expectedNightlyRatePaise: 375050, ...overrides,
  };
}

test("a Guest confirms one room at the displayed price and only they can see it", async () => {
  const { hotelId, roomTypeId } = await site.publishHotel(adminCookie);
  const checkout = `/api/bookings/checkout/${roomTypeId}`;
  assert.equal((await site.api(checkout)).status, 401);
  const quote = await site.api(checkout, "GET", firstGuest);
  assert.equal(quote.status, 200);
  assert.deepEqual(await quote.json(), {
    hotelId, hotelName: "Mandovi Rooms", roomTypeId, roomTypeName: "Standard",
    maxPartySize: 2, nightlyRatePaise: 375050, timeZone: "Asia/Kolkata", today: "2030-01-06",
  });

  const input = reservation(roomTypeId);
  assert.equal((await site.api("/api/bookings", "POST", undefined, input)).status, 401);
  const response = await site.api("/api/bookings", "POST", firstGuest, input);
  assert.equal(response.status, 201);
  const { id }: { id: string } = await response.json();
  const detail = await site.api(`/api/bookings/${id}`, "GET", firstGuest);
  assert.equal(detail.status, 200);
  assert.deepEqual(await detail.json(), {
    id, hotelName: "Mandovi Rooms", roomTypeName: "Standard", checkIn: "2030-01-12", checkOut: "2030-01-14",
    partySize: 2, nightlyRatePaise: 375050, nights: 2, totalPaise: 750100, status: "confirmed", canCancel: true,
  });
  assert.equal((await site.api(`/api/bookings/${id}`, "GET", secondGuest)).status, 404);
  const own: { id: string }[] = await (await site.api("/api/bookings", "GET", firstGuest)).json();
  const other: { id: string }[] = await (await site.api("/api/bookings", "GET", secondGuest)).json();
  assert.ok(own.some((booking) => booking.id === id));
  assert.ok(!other.some((booking) => booking.id === id));
});

test("two Guests competing for the last room produce just one confirmed Booking", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie);
  for (let occupied = 0; occupied < 9; occupied++) {
    const response = await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId));
    assert.equal(response.status, 201);
    await response.json();
  }

  const attempts = await Promise.all([
    site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId)),
    site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId)),
  ]);
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [201, 409]);
  const rejected = attempts.find(({ status }) => status === 409);
  assert.ok(rejected);
  assert.match((await rejected.json()).message, /sold out for at least one/i);
  const overlapping = await site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId, { checkIn: "2030-01-13", checkOut: "2030-01-15" }));
  assert.equal(overlapping.status, 409);
  const adjacent = await site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId, { checkIn: "2030-01-14", checkOut: "2030-01-15" }));
  assert.equal(adjacent.status, 201);
});

test("check-outs release rooms for arrivals on the same night within a longer stay", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie);
  for (let occupied = 0; occupied < 8; occupied++) {
    assert.equal((await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId))).status, 201);
  }
  for (const dates of [{ checkOut: "2030-01-13" }, { checkIn: "2030-01-13" }]) {
    assert.equal((await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, dates))).status, 201);
  }
  const spanningBothNights = await site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId));
  assert.equal(spanningBothNights.status, 201);
});

test("the hotel calendar controls check-in, and invalid dates, party sizes and prices fail at checkout", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie, "Pacific/Kiritimati");
  const quote = await site.api(`/api/bookings/checkout/${roomTypeId}`, "GET", firstGuest);
  assert.equal((await quote.json()).today, "2030-01-07");

  const rejectedDates = [
    { checkIn: "2030-01-06", checkOut: "2030-01-08" },
    { checkIn: "2030-01-12", checkOut: "2030-01-12" },
    { checkIn: "2030-02-30", checkOut: "2030-03-02" },
  ];
  for (const dates of rejectedDates) {
    assert.equal((await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, dates))).status, 422);
  }
  assert.equal((await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, { partySize: 3 }))).status, 422);
  const staleRate = await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, { expectedNightlyRatePaise: 375000 }));
  assert.equal(staleRate.status, 409);
  assert.match((await staleRate.json()).message, /nightly rate changed/i);
  const sameDayArrival = await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, { checkIn: "2030-01-07", checkOut: "2030-01-08" }));
  assert.equal(sameDayArrival.status, 201);
});

test("retrying the same checkout returns the same Booking instead of reserving another room", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie);
  const input = reservation(roomTypeId);
  const responses = await Promise.all([
    site.api("/api/bookings", "POST", firstGuest, input),
    site.api("/api/bookings", "POST", firstGuest, input),
  ]);
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 201]);
  const [first, replay] = await Promise.all(responses.map((response) => response.json()));
  assert.equal(first.id, replay.id);
  assert.equal((await site.api("/api/bookings", "POST", firstGuest, { ...input, partySize: 1 })).status, 409);
});

test("only the owner can cancel a Booking and keep it in their history", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie);
  const input = reservation(roomTypeId);
  const first = await site.api("/api/bookings", "POST", firstGuest, input);
  assert.equal(first.status, 201);
  const { id }: { id: string } = await first.json();
  const cancelPath = `/api/bookings/${id}/cancel`;
  assert.equal((await site.api(cancelPath, "POST")).status, 401);
  assert.equal((await site.api(cancelPath, "POST", secondGuest)).status, 404);

  const cancelled = await site.api(cancelPath, "POST", firstGuest);
  assert.equal(cancelled.status, 200);
  assert.equal((await cancelled.json()).status, "cancelled");
  const detail = await site.api(`/api/bookings/${id}`, "GET", firstGuest);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).canCancel, false);
  const history: { id: string; status: string; totalPaise: number }[] = await (await site.api("/api/bookings", "GET", firstGuest)).json();
  const record = history.find((item) => item.id === id);
  assert.equal(record?.status, "cancelled");
  assert.equal(record?.totalPaise, 750100);

  assert.equal((await site.api(cancelPath, "POST", firstGuest)).status, 200);
  const replay = await site.api("/api/bookings", "POST", firstGuest, input);
  assert.equal(replay.status, 200);
  const replayed: { id: string; status: string } = await replay.json();
  assert.equal(replayed.id, id);
  assert.equal(replayed.status, "cancelled");
});

test("cancelling a Booking releases exactly one room for the same nights", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie);
  const first = await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId));
  assert.equal(first.status, 201);
  const { id }: { id: string } = await first.json();
  for (let index = 0; index < 9; index++) {
    assert.equal((await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId))).status, 201);
  }
  assert.equal((await site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId))).status, 409);

  const cancelPath = `/api/bookings/${id}/cancel`;
  const cancellations = await Promise.all([
    site.api(cancelPath, "POST", firstGuest),
    site.api(cancelPath, "POST", firstGuest),
  ]);
  assert.deepEqual(cancellations.map(({ status }) => status), [200, 200]);
  const replacements = await Promise.all([
    site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId)),
    site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId)),
  ]);
  assert.deepEqual(replacements.map(({ status }) => status).sort(), [201, 409]);
});

test("cancellation closes at midnight on the hotel's check-in date", async () => {
  const { roomTypeId } = await site.publishHotel(adminCookie, "Pacific/Kiritimati");
  currentTime = new Date("2030-01-06T09:59:59Z");
  try {
    const arrive = { checkIn: "2030-01-07", checkOut: "2030-01-09" };
    const newBooking = await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, arrive));
    assert.equal(newBooking.status, 201);
    const { id }: { id: string } = await newBooking.json();
    const path = `/api/bookings/${id}`;
    assert.equal((await (await site.api(path, "GET", firstGuest)).json()).canCancel, true);

    const early = await site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, arrive));
    assert.equal(early.status, 201);
    const { id: earlyId }: { id: string } = await early.json();
    const earlyCancel = `/api/bookings/${earlyId}/cancel`;
    assert.equal((await site.api(earlyCancel, "POST", firstGuest)).status, 200);

    for (const instant of ["2030-01-06T10:00:00Z", "2030-01-07T10:00:00Z"]) {
      currentTime = new Date(instant);
      const response = await site.api(`${path}/cancel`, "POST", firstGuest);
      assert.equal(response.status, 409);
      assert.match((await response.json()).message, /before the hotel.*check-in date/i);
      assert.equal((await site.api(earlyCancel, "POST", firstGuest)).status, 409);
      const booking = await (await site.api(path, "GET", firstGuest)).json();
      assert.equal(booking.status, "confirmed");
      assert.equal(booking.canCancel, false);
    }
  } finally {
    currentTime = bookingTestClock();
  }
});
