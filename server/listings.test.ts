import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startStayTestSite, testPhoto } from "../tests/stay-test-site.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
let site: Awaited<ReturnType<typeof startStayTestSite>>;
let adminCookie: string;
let guestCookie: string;

before(async () => {
  site = await startStayTestSite(databaseUrl);
  adminCookie = await site.signIn(true);
  guestCookie = await site.signIn();
});

after(async () => { await site?.close(); });

test("a Site Admin can save a draft that guests cannot create or see", async () => {
  const name = "Mandovi House";
  assert.equal((await site.api("/api/admin/listings", "POST", undefined, { name })).status, 401);
  assert.equal((await site.api("/api/admin/listings", "POST", guestCookie, { name })).status, 403);

  const saved = await site.api("/api/admin/listings", "POST", adminCookie, { name });
  assert.equal(saved.status, 201);
  const { id }: { id: string } = await saved.json();
  const detail = await site.api(`/api/admin/listings/${id}`, "GET", adminCookie);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).name, name);
  assert.equal((await site.api(`/api/admin/listings/${id}`, "GET", guestCookie)).status, 403);
  assert.equal((await site.api(`/api/listings/${id}`)).status, 404);
  const gallery: { id: string }[] = await (await site.api("/api/listings")).json();
  assert.ok(!gallery.some((listing) => listing.id === id));
});

test("only a complete Hotel Listing can be published and browsed", async () => {
  const name = "Panjim Bay House";
  const drafted = await site.api("/api/admin/listings", "POST", adminCookie, { name });
  const { id }: { id: string } = await drafted.json();
  const adminPath = `/api/admin/listings/${id}`;
  const publish = (cookie = adminCookie) => site.api(`${adminPath}/publish`, "POST", cookie);
  assert.equal((await publish()).status, 422);
  assert.equal((await publish(guestCookie)).status, 403);

  const rooms = [
    { name: "Standard", capacity: 10, maxPartySize: 2, nightlyRatePaise: 375000, beachView: false },
    { name: "Suite", capacity: 9, maxPartySize: 4, nightlyRatePaise: 825000, beachView: true },
  ];
  const details = {
    name, city: "Panjim", address: "12 Bay Road", pin: { latitude: 15.49, longitude: 73.82 },
    amenities: ["wifi", "parking"], roomTypes: rooms,
  };
  assert.equal((await site.api(adminPath, "PUT", adminCookie, details)).status, 204);
  const withoutPhotos = await publish();
  assert.equal(withoutPhotos.status, 422);
  assert.match((await withoutPhotos.json()).message, /exactly three photos/i);
  function photo(bytes = testPhoto) {
    return fetch(`${site.origin}${adminPath}/photos`, {
      method: "POST", headers: { Origin: site.origin, Cookie: adminCookie, "Content-Type": "image/png" }, body: new Uint8Array(bytes),
    });
  }
  assert.equal((await photo(Buffer.from("not an image"))).status, 415);
  const firstUpload = await photo();
  assert.equal(firstUpload.status, 201);
  const first: { id: string; url: string } = await firstUpload.json();
  assert.match(first.url, /^\/api\/admin\/listings\//);
  const uppercasePath = `/api/admin/listings/${id.toUpperCase()}`;
  const draft = await site.api(uppercasePath, "GET", adminCookie);
  assert.equal(draft.status, 200);
  assert.equal((await draft.json()).photos[0].url, `${uppercasePath}/photos/${first.id}/preview`);
  assert.equal((await site.api(first.url, "GET", guestCookie)).status, 403);
  assert.equal((await site.api(first.url)).status, 401);
  const preview = await fetch(`${site.origin}${first.url}`, { headers: { Cookie: adminCookie }, redirect: "manual" });
  assert.equal(preview.status, 302);
  assert.match(preview.headers.get("location") ?? "", /^https:\/\/api\.cloudinary\.com\//);
  for (let index = 0; index < 2; index++) assert.equal((await photo()).status, 201);
  assert.equal((await photo()).status, 409);
  assert.equal((await site.api(`${adminPath}/photos/${first.id}`, "DELETE", adminCookie)).status, 204);
  const replacementUpload = await photo();
  assert.equal(replacementUpload.status, 201);
  const replacement: { id: string } = await replacementUpload.json();

  const insufficientCapacity = await publish();
  assert.equal(insufficientCapacity.status, 422);
  assert.match((await insufficientCapacity.json()).message, /at least 10 rooms/i);
  rooms[1].capacity = 12;
  assert.equal((await site.api(adminPath, "PUT", adminCookie, { ...details, roomTypes: [rooms[0]] })).status, 204);
  assert.equal((await publish()).status, 422);
  assert.equal((await site.api(adminPath, "PUT", adminCookie, details)).status, 204);
  assert.equal((await publish()).status, 200);

  const publicDetail = await site.api(`/api/listings/${id}`);
  assert.equal(publicDetail.status, 200);
  const listing = await publicDetail.json();
  assert.equal(listing.name, name);
  assert.equal(listing.city, "Panjim");
  assert.deepEqual(listing.pin, details.pin);
  assert.deepEqual(listing.amenities, ["wifi", "parking"]);
  assert.equal(listing.photos.length, 3);
  assert.equal(listing.photos[2].id, replacement.id);
  assert.ok(listing.photos.every((item: { url: string; assetId?: string }) => item.url.startsWith("https://res.cloudinary.com/stay-demo/") && !item.assetId));
  assert.equal(listing.roomTypes.find((room: { name: string }) => room.name === "Suite").nightlyRatePaise, 825000);
  const gallery: { id: string }[] = await (await site.api("/api/listings")).json();
  assert.ok(gallery.some((item) => item.id === id));
  assert.equal((await site.api(adminPath, "PUT", adminCookie, details)).status, 409);
  assert.equal((await photo()).status, 409);
});
