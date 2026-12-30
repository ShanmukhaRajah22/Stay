import { and, eq } from "drizzle-orm";
import { connectDatabase } from "./db/database.ts";
import type { DatabaseTransaction } from "./db/database.ts";
import { hotelListing, listingPhoto, roomType } from "./db/listing-schema.ts";
import { listingReview } from "./db/schema.ts";
import { readDatabaseUrl } from "./env.ts";

const destinations = [
  { city: "Panjim", region: "Goa", pin: [15.4989, 73.8278], coastal: true, cover: "palms", names: ["Casa Brisa", "Miramar Dunes", "The Mandovi House", "Salt & Mango", "Panjim Veranda", "Fontainhas Courtyard"] },
  { city: "Kochi", region: "Kerala", pin: [9.9665, 76.2428], coastal: true, cover: "terrace", names: ["Coconut & Lime", "Harbour Ledger", "Fort Kochi Garden", "Malabar Houseboat Inn", "Spice Tide Lodge", "The Pepper Veranda"] },
  { city: "Jaipur", region: "Rajasthan", pin: [26.9239, 75.8267], coastal: false, cover: "courtyard", names: ["Amber Terrace", "Sandstone Library", "The Pink Courtyard", "Hawa House", "Gulmohar Retreat", "Marigold Residency"] },
  { city: "Puducherry", region: "Coromandel Coast", pin: [11.9357, 79.8352], coastal: true, cover: "retreat", names: ["Bougainvillea Lane", "Coral Rue", "Maison des Vents", "The Blue Shutter", "Promenade Lantern", "Villa Tamarind"] },
];

async function addSampleReviews(tx: DatabaseTransaction, listingId: string, number: number, coastal: boolean) {
  const entries = [
    { rating: 5, comment: coastal
      ? "We spent our mornings by the water. The room had plenty of space, and the walk into town was easy."
      : "A quiet room after a full day out. The courtyard was a lovely place to have breakfast." },
    { rating: 4, comment: "The room was comfortable and check-in was easy. We especially appreciated being able to walk to dinner." },
  ];
  const added = await tx.insert(listingReview).values(entries.map((entry, index) => ({
    id: `1462d38a-afe0-4680-9c74-${String(number * 10 + index).padStart(12, "0")}`, listingId, ...entry,
  }))).onConflictDoNothing({ target: listingReview.id }).returning({ id: listingReview.id });
  return added.length;
}

const url = new URL(readDatabaseUrl());
const overridesTarget = ["host", "hostaddr", "database", "dbname"].some((option) => url.searchParams.has(option));
const [target, ...extraArguments] = process.argv.slice(2);
const local = target === undefined && process.env.NODE_ENV !== "production"
  && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) && url.pathname === "/stay";
const neonProduction = target === "--neon-production" && extraArguments.length === 0
  && process.env.NEON_BRANCH === "production" && process.env.NEON_BRANCH_ID?.startsWith("br-")
  && url.hostname.endsWith(".neon.tech");
if (overridesTarget || (!local && !neonProduction)) {
  throw new Error("Demo listings can only be added to the local stay development database or the configured Neon production branch with --neon-production.");
}

const { db, pool } = connectDatabase(url.href);
try {
  const inserted = await db.transaction(async (tx) => {
    let listings = 0;
    let reviews = 0;
    for (const [destinationIndex, destination] of destinations.entries()) {
      for (const [index, name] of destination.names.entries()) {
        const number = destinationIndex * 6 + index + 1;
        const id = `8a73d150-e1c6-4f33-9be0-${String(number).padStart(12, "0")}`;
        const [listing] = await tx.insert(hotelListing).values({
          id, name, status: "published", city: destination.city, address: `${destination.city}, ${destination.region}`,
          latitude: destination.pin[0] + index * 0.002, longitude: destination.pin[1] - index * 0.003,
          amenities: index % 2 === 0 ? ["wifi", "parking", "breakfast", "pool"] : ["wifi", "parking", "air-conditioning", "restaurant"],
        }).onConflictDoNothing({ target: hotelListing.id }).returning({ id: hotelListing.id });
        if (!listing) {
          // Only backfill sample reviews on listings created by this seed.
          const [demoPhoto] = await tx.select({ id: listingPhoto.id }).from(listingPhoto)
            .where(and(eq(listingPhoto.listingId, id), eq(listingPhoto.assetId, `stay-demo/${number}/0`))).limit(1);
          if (demoPhoto) reviews += await addSampleReviews(tx, id, number, destination.coastal);
          continue;
        }

        const firstPhoto = index % 2 === 0 ? destination.cover : destination.coastal ? "waterside" : "terrace";
        const photos = [firstPhoto, index % 2 === 0 ? "suite" : "room", "pool"];
        await tx.insert(listingPhoto).values(photos.map((photo, position) => ({
          listingId: id, position, assetId: `stay-demo/${number}/${position}`, url: `/images/stay/${photo}.webp`,
        })));
        const rate = 325_000 + index * 49_000 + destinationIndex * 22_000;
        const rooms = [
          { name: "Classic Room", capacity: 12, maxPartySize: 2, nightlyRatePaise: rate, beachView: false },
          { name: destination.coastal ? "Sea View Suite" : "Courtyard Suite", capacity: 10, maxPartySize: 4, nightlyRatePaise: rate + 215_000, beachView: destination.coastal },
        ];
        if (index % 2 === 0) rooms.push({ name: "Family Room", capacity: 10, maxPartySize: 5, nightlyRatePaise: rate + 310_000, beachView: false });
        await tx.insert(roomType).values(rooms.map((room, position) => ({ ...room, listingId: id, position })));
        listings += 1;
        reviews += await addSampleReviews(tx, id, number, destination.coastal);
      }
    }
    return { listings, reviews };
  });
  console.log(`Added ${inserted.listings} demo listings and ${inserted.reviews} sample reviews.`);
} finally {
  await pool.end();
}
