import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { PublishedRoomTypeUpdate, SaveListingDraft } from "../../../shared/listings.ts";
import type { Database, DatabaseTransaction } from "../../db/database.ts";
import { hotelListing, listingPhoto, roomType } from "../../db/listing-schema.ts";

export type ListingAudience = "guest" | "site-admin";
export type ListingRow = typeof hotelListing.$inferSelect;
type ListingReader = Pick<Database, "select">;

function publicationFilter(audience: ListingAudience) {
  return audience === "guest" ? eq(hotelListing.status, "published") : undefined;
}

export function listingCoverUrl(db: ListingReader) {
  const cover = db.select({ url: listingPhoto.url }).from(listingPhoto)
    .where(eq(listingPhoto.listingId, hotelListing.id)).orderBy(asc(listingPhoto.position)).limit(1);
  return sql<string | null>`(${cover})`;
}

export function listSummaries(db: Database, audience: ListingAudience) {
  return db.select({
    id: hotelListing.id, name: hotelListing.name, status: hotelListing.status,
    city: hotelListing.city, address: hotelListing.address, coverUrl: audience === "guest" ? listingCoverUrl(db) : sql<null>`null`,
  }).from(hotelListing).where(publicationFilter(audience))
    .orderBy(asc(hotelListing.name), asc(hotelListing.id));
}

export async function findListing(db: ListingReader, id: string, audience: ListingAudience) {
  const [listing] = await db.select().from(hotelListing).where(and(eq(hotelListing.id, id), publicationFilter(audience)));
  return listing;
}

export function listPhotos(db: ListingReader, id: string) {
  return db.select({ id: listingPhoto.id, url: listingPhoto.url, position: listingPhoto.position }).from(listingPhoto)
    .where(eq(listingPhoto.listingId, id)).orderBy(asc(listingPhoto.position));
}

export function listRoomTypes(db: ListingReader, id: string) {
  return db.select({
    id: roomType.id, name: roomType.name, capacity: roomType.capacity, maxPartySize: roomType.maxPartySize,
    nightlyRatePaise: roomType.nightlyRatePaise, beachView: roomType.beachView,
  }).from(roomType).where(eq(roomType.listingId, id)).orderBy(asc(roomType.position));
}

export async function insertDraft(db: Database, name: string) {
  const [draft] = await db.insert(hotelListing).values({ name }).returning({ id: hotelListing.id });
  return draft;
}

export async function lockListing(tx: DatabaseTransaction, id: string) {
  const [listing] = await tx.select().from(hotelListing).where(eq(hotelListing.id, id)).for("update");
  return listing;
}

export async function updateDraft(tx: DatabaseTransaction, id: string, input: SaveListingDraft) {
  const { pin, roomTypes, ...fields } = input;
  await tx.update(hotelListing).set({ ...fields, latitude: pin?.latitude ?? null, longitude: pin?.longitude ?? null })
    .where(eq(hotelListing.id, id));
  // Draft Room Types have no Bookings, so they can be replaced together.
  await tx.delete(roomType).where(eq(roomType.listingId, id));
  if (roomTypes.length > 0) {
    await tx.insert(roomType).values(roomTypes.map((room, position) => ({ ...room, position, listingId: id })));
  }
}

export async function updateRoomType(tx: DatabaseTransaction, id: string, input: PublishedRoomTypeUpdate) {
  await tx.update(roomType).set(input).where(eq(roomType.id, id));
}

export async function insertPhoto(tx: DatabaseTransaction, values: typeof listingPhoto.$inferInsert) {
  const [photo] = await tx.insert(listingPhoto).values(values).returning({ id: listingPhoto.id });
  return photo;
}

export async function referencesAsset(db: ListingReader, assetId: string) {
  const [photo] = await db.select({ id: listingPhoto.id }).from(listingPhoto)
    .where(eq(listingPhoto.assetId, assetId));
  return Boolean(photo);
}

export async function findPhoto(db: ListingReader, id: string, photoId: string) {
  const [photo] = await db.select({ assetId: listingPhoto.assetId, url: listingPhoto.url }).from(listingPhoto)
    .where(and(eq(listingPhoto.listingId, id), eq(listingPhoto.id, photoId)));
  return photo;
}

export async function deletePhoto(tx: DatabaseTransaction, id: string, photoId: string) {
  const [removed] = await tx.delete(listingPhoto).where(and(eq(listingPhoto.listingId, id), eq(listingPhoto.id, photoId)))
    .returning({ assetId: listingPhoto.assetId });
  return removed;
}

export async function setMissingTimeZone(db: Database, id: string, timeZone: string) {
  const [saved] = await db.update(hotelListing).set({ timeZone }).where(and(eq(hotelListing.id, id),
    eq(hotelListing.status, "published"), isNull(hotelListing.timeZone))).returning({ id: hotelListing.id });
  return saved;
}

export async function markPublished(tx: DatabaseTransaction, id: string) {
  await tx.update(hotelListing).set({ status: "published" }).where(eq(hotelListing.id, id));
}

export async function markArchived(tx: DatabaseTransaction, id: string) {
  await tx.update(hotelListing).set({ status: "archived" }).where(eq(hotelListing.id, id));
}
