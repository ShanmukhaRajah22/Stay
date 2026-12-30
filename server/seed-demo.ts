import { connectDatabase } from "./db/database.ts";
import { hotelListing, listingPhoto, roomType } from "./db/listing-schema.ts";
import { readDatabaseUrl } from "./env.ts";

const destinations = [
  { city: "Panjim", region: "Goa", pin: [15.4989, 73.8278], coastal: true, cover: "palms", names: ["Casa Brisa", "Miramar Dunes", "The Mandovi House", "Salt & Mango", "Panjim Veranda", "Fontainhas Courtyard"] },
  { city: "Kochi", region: "Kerala", pin: [9.9665, 76.2428], coastal: true, cover: "terrace", names: ["Coconut & Lime", "Harbour Ledger", "Fort Kochi Garden", "Malabar Houseboat Inn", "Spice Tide Lodge", "The Pepper Veranda"] },
  { city: "Jaipur", region: "Rajasthan", pin: [26.9239, 75.8267], coastal: false, cover: "courtyard", names: ["Amber Terrace", "Sandstone Library", "The Pink Courtyard", "Hawa House", "Gulmohar Retreat", "Marigold Residency"] },
  { city: "Puducherry", region: "Coromandel Coast", pin: [11.9357, 79.8352], coastal: true, cover: "retreat", names: ["Bougainvillea Lane", "Coral Rue", "Maison des Vents", "The Blue Shutter", "Promenade Lantern", "Villa Tamarind"] },
];

const url = new URL(readDatabaseUrl());
const overridesTarget = ["host", "hostaddr", "database", "dbname"].some((option) => url.searchParams.has(option));
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  || url.pathname !== "/stay" || overridesTarget) {
  throw new Error("Demo listings can only be added to the local stay development database.");
}

const { db, pool } = connectDatabase(url.href);
try {
  const inserted = await db.transaction(async (tx) => {
    let added = 0;
    for (const [destinationIndex, destination] of destinations.entries()) {
      for (const [index, name] of destination.names.entries()) {
        const number = destinationIndex * 6 + index + 1;
        const id = `8a73d150-e1c6-4f33-9be0-${String(number).padStart(12, "0")}`;
        const [listing] = await tx.insert(hotelListing).values({
          id, name, status: "published", city: destination.city, address: `${destination.city}, ${destination.region}`,
          latitude: destination.pin[0] + index * 0.002, longitude: destination.pin[1] - index * 0.003,
          amenities: index % 2 === 0 ? ["wifi", "parking", "breakfast", "pool"] : ["wifi", "parking", "air-conditioning", "restaurant"],
        }).onConflictDoNothing({ target: hotelListing.id }).returning({ id: hotelListing.id });
        if (!listing) continue;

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
        added += 1;
      }
    }
    return added;
  });
  console.log(`Added ${inserted} demo listings. Existing listings were left intact.`);
} finally {
  await pool.end();
}
