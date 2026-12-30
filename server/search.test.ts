import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { bookingTestClock, startStayTestSite } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
let site: Awaited<ReturnType<typeof startStayTestSite>>;
let adminCookie: string;
let guestCookie: string;

before(async () => {
  site = await startStayTestSite(databaseUrl, { now: bookingTestClock });
  adminCookie = await site.signIn(true);
  guestCookie = await site.signIn();
});

after(async () => { await site?.close(); });

test("search applies hotel filters and requires the same Room Type to match every room filter", async () => {
  const city = `Bay ${randomUUID()}`;
  const { hotelId } = await site.publishHotel(adminCookie, undefined, "Harbour Lodge", { city, amenities: ["wifi", "parking"] });
  await site.publishHotel(adminCookie, undefined, "Garden Lodge", { city, amenities: ["wifi"] });
  const query = new URLSearchParams({ location: city.toUpperCase(), maxRate: "5000", partySize: "2", beachView: "true" });
  query.append("amenity", "wifi");
  query.append("amenity", "parking");

  const splitMatch = await site.api(`/api/search?${query}`);
  assert.equal(splitMatch.status, 200);
  assert.deepEqual((await splitMatch.json()).hotels, []);

  query.set("maxRate", "8250");
  query.set("partySize", "4");
  const validMatch = await site.api(`/api/search?${query}`);
  assert.equal(validMatch.status, 200);
  const result = await validMatch.json();
  assert.equal(result.availabilityChecked, false);
  assert.deepEqual(result.hotels.map(({ id }: { id: string }) => id), [hotelId]);
  assert.deepEqual(result.hotels[0].roomTypes.map(({ name }: { name: string }) => name), ["Suite"]);
  assert.equal(result.hotels[0].roomTypes[0].nightlyRatePaise, 825000);

  query.set("partySize", "5");
  assert.deepEqual((await (await site.api(`/api/search?${query}`)).json()).hotels, []);
});

test("one sold-out night removes a Room Type until a Booking is cancelled", async () => {
  const city = `Dune ${randomUUID()}`;
  const { hotelId, roomTypeId } = await site.publishHotel(adminCookie, undefined, "Dune House", { city });
  let bookingId = "";
  for (let occupied = 0; occupied < 10; occupied++) {
    const booking = await site.api("/api/bookings", "POST", guestCookie, {
      roomTypeId, checkoutId: randomUUID(), checkIn: "2030-01-13", checkOut: "2030-01-14",
      partySize: 1, expectedNightlyRatePaise: 375050,
    });
    assert.equal(booking.status, 201);
    bookingId = (await booking.json()).id;
  }

  const query = new URLSearchParams({ location: city, maxRate: "4000", checkIn: "2030-01-12", checkOut: "2030-01-15" });
  const unavailable = await site.api(`/api/search?${query}`);
  assert.equal(unavailable.status, 200);
  const result = await unavailable.json();
  assert.deepEqual(result.hotels, []);
  assert.equal(result.availabilityChecked, true);

  query.set("checkIn", "2030-01-14");
  const afterCheckOut = await site.api(`/api/search?${query}`);
  assert.equal((await afterCheckOut.json()).hotels[0].id, hotelId);

  assert.equal((await site.api(`/api/bookings/${bookingId}/cancel`, "POST", guestCookie)).status, 200);
  query.set("checkIn", "2030-01-12");
  const afterCancellation = await site.api(`/api/search?${query}`);
  const hotels = (await afterCancellation.json()).hotels;
  assert.deepEqual(hotels[0].roomTypes.map(({ id }: { id: string }) => id), [roomTypeId]);

  query.delete("checkOut");
  const invalid = await site.api(`/api/search?${query}`);
  assert.equal(invalid.status, 400);
  assert.match((await invalid.json()).message, /both check-in and check-out/);
});

test("dated results use the hotel's calendar and exclude archived listings", async () => {
  const city = `Lagoon ${randomUUID()}`;
  const { hotelId } = await site.publishHotel(adminCookie, "Pacific/Kiritimati", "Lagoon Inn", { city });
  const archived = await site.publishHotel(adminCookie, undefined, "Old Lagoon Inn", { city });
  assert.equal((await site.api(`/api/admin/listings/${archived.hotelId}/archive`, "POST", adminCookie)).status, 204);

  const query = new URLSearchParams({ location: city, checkIn: "2030-01-06", checkOut: "2030-01-08" });
  assert.deepEqual((await (await site.api(`/api/search?${query}`)).json()).hotels, []);

  query.set("checkIn", "2030-01-07");
  const result = await (await site.api(`/api/search?${query}`)).json();
  assert.deepEqual(result.hotels.map(({ id }: { id: string }) => id), [hotelId]);
});

test("search rejects filters that PostgreSQL cannot represent", async () => {
  const invalidDates = await site.api("/api/search?checkIn=0000-01-01&checkOut=0000-01-02");
  assert.equal(invalidDates.status, 400);
  assert.match((await invalidDates.json()).message, /valid check-in date/);
  const invalidLocation = await site.api("/api/search?location=Panjim%00");
  assert.equal(invalidLocation.status, 400);
  assert.match((await invalidLocation.json()).message, /valid location/);
});
