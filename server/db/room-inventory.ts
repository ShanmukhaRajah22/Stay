import { asc, eq } from "drizzle-orm";
import type { DatabaseTransaction } from "./database.ts";
import { roomType } from "./listing-schema.ts";

export async function lockRoomType(tx: DatabaseTransaction, id: string) {
  const [room] = await tx.select({ listingId: roomType.listingId, capacity: roomType.capacity })
    .from(roomType).where(eq(roomType.id, id)).for("update");
  return room;
}

export async function lockListingRoomTypes(tx: DatabaseTransaction, listingId: string) {
  await tx.select({ id: roomType.id }).from(roomType).where(eq(roomType.listingId, listingId))
    .orderBy(asc(roomType.id)).for("update");
}
