import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, before, test } from "node:test";
import { promisify } from "node:util";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createApp } from "./app.ts";
import { connectDatabase } from "./database.ts";

const databaseUrl = process.env.TEST_DATABASE_URL;
assert.ok(databaseUrl, "Set TEST_DATABASE_URL to a separate PostgreSQL test database.");
const { db, pool } = connectDatabase(databaseUrl);
const server = createServer();
const inbox = new Map<string, string>();
let origin: string;
let adminCookie: string;
let guestCookie: string;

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
    authSecret: "stay-listing-tests-use-a-local-secret-only",
    sendEmail: async (email) => { inbox.set(email.to, email.link); },
    checkAuthLimit: async () => ({ success: true, reset: Date.now() }),
    listingImages: {
      upload: async () => {
        const assetId = randomUUID();
        return { assetId, url: `https://res.cloudinary.com/stay-demo/image/upload/${assetId}.png` };
      },
      preview: ({ assetId }) => `https://api.cloudinary.com/v1_1/stay-demo/image/download?public_id=${assetId}`,
      remove: async () => {},
    },
  }));
  adminCookie = await signIn(true);
  guestCookie = await signIn(false);
});

after(async () => {
  if (server.listening) {
    server.close();
    await once(server, "close");
  }
  await pool.end();
});

function request(path: string, method = "GET", cookie?: string, data?: object) {
  return fetch(`${origin}${path}`, {
    method,
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(data ? { "Content-Type": "application/json" } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
}

async function signIn(admin: boolean) {
  const credentials = { email: `${randomUUID()}@example.com`, password: "stay-listing-test-password" };
  const signup = await request("/api/auth/sign-up/email", "POST", undefined, { ...credentials, name: "Anita", callbackURL: "/sign-in" });
  assert.equal(signup.status, 200);
  const link = inbox.get(credentials.email);
  assert.ok(link);
  assert.equal((await fetch(link, { redirect: "manual" })).status, 302);
  if (admin) {
    await promisify(execFile)(process.execPath, ["server/grant-admin.ts", credentials.email], { env: { ...process.env, DATABASE_URL: databaseUrl } });
  }
  const login = await request("/api/auth/sign-in/email", "POST", undefined, credentials);
  assert.equal(login.status, 200);
  const cookie = login.headers.getSetCookie().find((value) => value.includes("session_token="));
  assert.ok(cookie);
  return cookie.split(";", 1)[0];
}

test("a Site Admin can save a draft that guests cannot create or see", async () => {
  const name = "Mandovi House";
  assert.equal((await request("/api/admin/listings", "POST", undefined, { name })).status, 401);
  assert.equal((await request("/api/admin/listings", "POST", guestCookie, { name })).status, 403);

  const saved = await request("/api/admin/listings", "POST", adminCookie, { name });
  assert.equal(saved.status, 201);
  const { id }: { id: string } = await saved.json();
  const detail = await request(`/api/admin/listings/${id}`, "GET", adminCookie);
  assert.equal(detail.status, 200);
  assert.equal((await detail.json()).name, name);
  assert.equal((await request(`/api/admin/listings/${id}`, "GET", guestCookie)).status, 403);
  assert.equal((await request(`/api/listings/${id}`)).status, 404);
  const gallery: { id: string }[] = await (await request("/api/listings")).json();
  assert.ok(!gallery.some((listing) => listing.id === id));
});

test("only a complete Hotel Listing can be published and browsed", async () => {
  const name = "Panjim Bay House";
  const drafted = await request("/api/admin/listings", "POST", adminCookie, { name });
  const { id }: { id: string } = await drafted.json();
  const adminPath = `/api/admin/listings/${id}`;
  const publish = (cookie = adminCookie) => request(`${adminPath}/publish`, "POST", cookie);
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
  assert.equal((await request(adminPath, "PUT", adminCookie, details)).status, 204);
  const withoutPhotos = await publish();
  assert.equal(withoutPhotos.status, 422);
  assert.match((await withoutPhotos.json()).message, /exactly three photos/i);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aSakAAAAASUVORK5CYII=", "base64");
  function photo(bytes = png) {
    return fetch(`${origin}${adminPath}/photos`, {
      method: "POST", headers: { Origin: origin, Cookie: adminCookie, "Content-Type": "image/png" }, body: new Uint8Array(bytes),
    });
  }
  assert.equal((await photo(Buffer.from("not an image"))).status, 415);
  const firstUpload = await photo();
  assert.equal(firstUpload.status, 201);
  const first: { id: string; url: string } = await firstUpload.json();
  assert.match(first.url, /^\/api\/admin\/listings\//);
  assert.equal((await request(first.url, "GET", guestCookie)).status, 403);
  assert.equal((await request(first.url)).status, 401);
  const preview = await fetch(`${origin}${first.url}`, { headers: { Cookie: adminCookie }, redirect: "manual" });
  assert.equal(preview.status, 302);
  assert.match(preview.headers.get("location") ?? "", /^https:\/\/api\.cloudinary\.com\//);
  for (let index = 0; index < 2; index++) assert.equal((await photo()).status, 201);
  assert.equal((await photo()).status, 409);
  assert.equal((await request(`${adminPath}/photos/${first.id}`, "DELETE", adminCookie)).status, 204);
  const replacementUpload = await photo();
  assert.equal(replacementUpload.status, 201);
  const replacement: { id: string } = await replacementUpload.json();

  const insufficientCapacity = await publish();
  assert.equal(insufficientCapacity.status, 422);
  assert.match((await insufficientCapacity.json()).message, /at least 10 rooms/i);
  rooms[1].capacity = 12;
  assert.equal((await request(adminPath, "PUT", adminCookie, { ...details, roomTypes: [rooms[0]] })).status, 204);
  assert.equal((await publish()).status, 422);
  assert.equal((await request(adminPath, "PUT", adminCookie, details)).status, 204);
  assert.equal((await publish()).status, 200);

  const publicDetail = await request(`/api/listings/${id}`);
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
  const gallery: { id: string }[] = await (await request("/api/listings")).json();
  assert.ok(gallery.some((item) => item.id === id));
  assert.equal((await request(adminPath, "PUT", adminCookie, details)).status, 409);
  assert.equal((await photo()).status, 409);
});
