import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { promisify } from "node:util";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createApp } from "../server/app.ts";
import { connectDatabase } from "../server/db/database.ts";
import type { ListingImages } from "../server/features/listings/listing-images.ts";
import type { SaveListingDraft } from "../shared/listings.ts";

export const testPhoto = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aSakAAAAASUVORK5CYII=", "base64",
);

export const bookingTestClock = () => new Date("2030-01-06T11:30:00Z");

type TestSiteOptions = Pick<Parameters<typeof createApp>[0], "clientDirectory" | "now" | "sendBookingEmail" | "diagnostics" | "aiSearch" | "neonAuth"> & {
  listingImages?: Partial<ListingImages>;
};

export async function startStayTestSite(databaseUrl: string, options: TestSiteOptions = {}) {
  const { db, pool } = connectDatabase(databaseUrl);
  const server = createServer();
  const inbox = new Map<string, string>();

  async function close() {
    try {
      if (server.listening) {
        const closed = once(server, "close");
        server.close();
        await closed;
      }
    } finally {
      await pool.end();
    }
  }

  let origin: string;
  try {
    await migrate(db, { migrationsFolder: "server/migrations" });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    origin = `http://127.0.0.1:${address.port}`;
    server.on("request", createApp({
      db, origin, ...options, authSecret: "stay-tests-use-a-local-secret-only",
      sendEmail: async (email) => { inbox.set(email.to, email.link); },
      checkAuthLimit: async () => ({ success: true, reset: Date.now() }),
      listingImages: {
        upload: async () => {
          const assetId = randomUUID();
          return { assetId, url: `https://res.cloudinary.com/stay-demo/image/upload/${assetId}.png` };
        },
        preview: ({ assetId }) => `https://api.cloudinary.com/v1_1/stay-demo/image/download?public_id=${assetId}`,
        remove: async () => {},
        ...options.listingImages,
      },
    }));
  } catch (error) {
    await close();
    throw error;
  }

  function api(path: string, method = "GET", cookie?: string, data?: object) {
    return fetch(`${origin}${path}`, {
      method,
      headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}), ...(data ? { "Content-Type": "application/json" } : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
  }

  async function verifiedGuest() {
    const credentials = { email: `${randomUUID()}@example.com`, password: "stay-booking-test-password" };
    const signup = await api("/api/auth/sign-up/email", "POST", undefined, { ...credentials, name: "Anita", callbackURL: "/sign-in" });
    assert.equal(signup.status, 200);
    const link = inbox.get(credentials.email);
    assert.ok(link);
    assert.equal((await fetch(link, { redirect: "manual" })).status, 302);
    return credentials;
  }

  async function signIn(admin = false) {
    const credentials = await verifiedGuest();
    if (admin) {
      await promisify(execFile)(process.execPath, ["server/grant-admin.ts", credentials.email], { env: { ...process.env, DATABASE_URL: databaseUrl } });
    }
    const login = await api("/api/auth/sign-in/email", "POST", undefined, credentials);
    assert.equal(login.status, 200);
    const cookie = login.headers.getSetCookie().find((value) => value.includes("session_token="));
    assert.ok(cookie);
    return cookie.split(";", 1)[0];
  }

  async function publishHotel(adminCookie: string, timeZone?: string, name = "Mandovi Rooms",
    details?: Partial<Pick<SaveListingDraft, "city" | "amenities">>) {
    const draft = await api("/api/admin/listings", "POST", adminCookie, { name });
    assert.equal(draft.status, 201);
    const { id }: { id: string } = await draft.json();
    const path = `/api/admin/listings/${id}`;
    const saved = await api(path, "PUT", adminCookie, {
      name, address: "12 Bay Road", city: "Panjim", pin: { latitude: 15.49, longitude: 73.82 }, amenities: ["wifi"],
      ...details,
      ...(timeZone ? { timeZone } : {}),
      roomTypes: [
        { name: "Standard", capacity: 10, maxPartySize: 2, nightlyRatePaise: 375050, beachView: false },
        { name: "Suite", capacity: 12, maxPartySize: 4, nightlyRatePaise: 825000, beachView: true },
      ],
    });
    assert.equal(saved.status, 204);
    for (let index = 0; index < 3; index++) {
      const photo = await fetch(`${origin}${path}/photos`, {
        method: "POST",
        headers: { Origin: origin, Cookie: adminCookie, "Content-Type": "image/png" },
        body: new Uint8Array(testPhoto),
      });
      assert.equal(photo.status, 201);
    }
    assert.equal((await api(`${path}/publish`, "POST", adminCookie)).status, 200);
    const listing: { roomTypes: { id: string; name: string }[] } = await (await api(`/api/listings/${id}`)).json();
    const room = listing.roomTypes.find((item) => item.name === "Standard");
    assert.ok(room);
    return { hotelId: id, roomTypeId: room.id };
  }

  return { origin, api, verifiedGuest, signIn, publishHotel, close };
}
