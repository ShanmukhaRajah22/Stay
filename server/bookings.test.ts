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
    partySize: 2, nightlyRatePaise: 375050, nights: 2, totalPaise: 750100, status: "confirmed", canCancel: true, reviewHotelId: hotelId,
  });
  assert.equal((await site.api(`/api/bookings/${id}`, "GET", secondGuest)).status, 404);
  const own: { id: string; canCancel: boolean }[] = await (await site.api("/api/bookings", "GET", firstGuest)).json();
  const other: { id: string }[] = await (await site.api("/api/bookings", "GET", secondGuest)).json();
  assert.equal(own.find((booking) => booking.id === id)?.canCancel, true);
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

test("changing a Nightly Rate updates new checkouts and preserves the confirmed price", async () => {
  const { hotelId, roomTypeId } = await site.publishHotel(adminCookie);
  const oldInput = reservation(roomTypeId);
  const confirmed = await site.api("/api/bookings", "POST", firstGuest, oldInput);
  assert.equal(confirmed.status, 201);
  const { id } = await confirmed.json();

  const updatePath = `/api/admin/listings/${hotelId}/room-types/${roomTypeId}`;
  const newRate = { nightlyRatePaise: 510075 };
  assert.equal((await site.api(updatePath, "PATCH", firstGuest, newRate)).status, 403);
  assert.equal((await site.api(updatePath, "PATCH", adminCookie, newRate)).status, 204);

  const existing = await site.api(`/api/bookings/${id}`, "GET", firstGuest);
  assert.equal((await existing.json()).totalPaise, 750100);
  const quote = await site.api(`/api/bookings/checkout/${roomTypeId}`, "GET", secondGuest);
  assert.equal((await quote.json()).nightlyRatePaise, 510075);

  assert.equal((await site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId))).status, 409);
  const newBooking = await site.api("/api/bookings", "POST", secondGuest,
    reservation(roomTypeId, { expectedNightlyRatePaise: 510075 }));
  assert.equal(newBooking.status, 201);
  assert.equal((await newBooking.json()).totalPaise, 1020150);
});

test("a capacity edit honors confirmed nights, cancellations, and a concurrent Booking", async () => {
  const { hotelId, roomTypeId } = await site.publishHotel(adminCookie);
  const path = `/api/admin/listings/${hotelId}/room-types/${roomTypeId}`;
  const editCapacity = (capacity: number, rate?: number) => site.api(path, "PATCH", adminCookie, {
    capacity, ...(rate === undefined ? {} : { nightlyRatePaise: rate }),
  });
  const book = (overrides: object = {}) => site.api("/api/bookings", "POST", firstGuest, reservation(roomTypeId, overrides));

  assert.equal((await editCapacity(9)).status, 400);
  assert.equal((await editCapacity(11)).status, 204);
  for (let occupied = 0; occupied < 10; occupied++) {
    assert.equal((await book()).status, 201);
  }
  const extra = await book({ checkIn: "2030-01-13", checkOut: "2030-01-15" });
  assert.equal(extra.status, 201);
  const extraId = (await extra.json()).id;

  const rejected = await editCapacity(10, 500000);
  assert.equal(rejected.status, 409);
  assert.match((await rejected.json()).message, /confirmed bookings/i);
  assert.equal((await site.api(`/api/bookings/${extraId}/cancel`, "POST", firstGuest)).status, 200);
  assert.equal((await book({ checkIn: "2030-01-14", checkOut: "2030-01-15" })).status, 201);

  const [edit, newBooking] = await Promise.all([editCapacity(10), book()]);
  assert.ok(
    (edit.status === 204 && newBooking.status === 409) || (edit.status === 409 && newBooking.status === 201),
    `Expected only one competing request to succeed. Edit ${edit.status}, Booking ${newBooking.status}.`,
  );
  const listing = await (await site.api(`/api/listings/${hotelId}`)).json();
  assert.equal(listing.roomTypes[0].capacity, edit.status === 204 ? 10 : 11);
  assert.equal(listing.roomTypes[0].nightlyRatePaise, 375050);
});

test("archiving removes a hotel from public browse while its Guests keep their Bookings", async () => {
  const { hotelId, roomTypeId } = await site.publishHotel(adminCookie);
  const input = reservation(roomTypeId);
  const booking = await site.api("/api/bookings", "POST", firstGuest, input);
  assert.equal(booking.status, 201);
  const { id } = await booking.json();
  const adminPath = `/api/admin/listings/${hotelId}`;
  const archivePath = `${adminPath}/archive`;

  assert.equal((await site.api(archivePath, "POST")).status, 401);
  assert.equal((await site.api(archivePath, "POST", firstGuest)).status, 403);
  assert.equal((await site.api(`/api/listings/${hotelId}`)).status, 200);
  assert.equal((await site.api(archivePath, "POST", adminCookie)).status, 204);
  assert.equal((await site.api(archivePath, "POST", adminCookie)).status, 204);

  const adminListing = await site.api(adminPath, "GET", adminCookie);
  assert.equal((await adminListing.json()).status, "archived");
  assert.equal((await site.api(`/api/listings/${hotelId}`)).status, 404);
  const publicListings: { id: string }[] = await (await site.api("/api/listings")).json();
  assert.ok(!publicListings.some((listing) => listing.id === hotelId));
  assert.equal((await site.api(`/api/bookings/checkout/${roomTypeId}`, "GET", secondGuest)).status, 404);
  assert.equal((await site.api("/api/bookings", "POST", secondGuest, reservation(roomTypeId))).status, 404);

  const replay = await site.api("/api/bookings", "POST", firstGuest, input);
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).id, id);
  const detail = await site.api(`/api/bookings/${id}`, "GET", firstGuest);
  assert.equal((await detail.json()).canCancel, true);
  const history: { id: string }[] = await (await site.api("/api/bookings", "GET", firstGuest)).json();
  assert.ok(history.some((entry) => entry.id === id));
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
  const cancelledDetail = await detail.json();
  assert.equal(cancelledDetail.canCancel, false);
  assert.equal(cancelledDetail.reviewHotelId, null);
  const history: { id: string; status: string; totalPaise: number; canCancel: boolean }[] = await (await site.api("/api/bookings", "GET", firstGuest)).json();
  const record = history.find((item) => item.id === id);
  assert.equal(record?.status, "cancelled");
  assert.equal(record?.totalPaise, 750100);
  assert.equal(record?.canCancel, false);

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
