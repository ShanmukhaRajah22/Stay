import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import type { SQLWrapper } from "drizzle-orm";
import type { BookingInput } from "../../../shared/bookings.ts";
import type { Database, DatabaseTransaction } from "../../db/database.ts";
import { hotelListing, roomType } from "../../db/listing-schema.ts";
import { booking } from "../../db/schema.ts";

export type BookingRow = typeof booking.$inferSelect;
export type BookingDates = Pick<BookingInput, "checkIn" | "checkOut">;
export type BookingReader = Pick<Database, "select">;

export async function findPublishedRoom(db: BookingReader, id: string) {
  const [room] = await db.select({
    hotelId: hotelListing.id, hotelName: hotelListing.name, timeZone: hotelListing.timeZone,
    roomTypeId: roomType.id, roomTypeName: roomType.name, capacity: roomType.capacity,
    maxPartySize: roomType.maxPartySize, nightlyRatePaise: roomType.nightlyRatePaise,
  }).from(roomType).innerJoin(hotelListing, eq(roomType.listingId, hotelListing.id))
    .where(and(eq(roomType.id, id), eq(hotelListing.status, "published")));
  return room;
}

function guestBookingDetails(db: BookingReader) {
  return db.select({
    row: booking, timeZone: hotelListing.timeZone, hotelId: hotelListing.id, listingStatus: hotelListing.status,
  }).from(booking)
    .innerJoin(roomType, eq(booking.roomTypeId, roomType.id))
    .innerJoin(hotelListing, eq(roomType.listingId, hotelListing.id));
}

export async function findGuestBooking(db: BookingReader, guestId: string, id: string) {
  const [owned] = await guestBookingDetails(db)
    .where(and(eq(booking.id, id), eq(booking.guestId, guestId)));
  return owned;
}

export function listGuestBookings(db: BookingReader, guestId: string) {
  return guestBookingDetails(db).where(eq(booking.guestId, guestId))
    .orderBy(desc(booking.createdAt), desc(booking.id));
}

export function confirmedBookingsAtHotel(db: BookingReader, guestId: string | SQLWrapper, listingId: string | SQLWrapper) {
  return db.select({ id: booking.id }).from(booking)
    .innerJoin(roomType, eq(booking.roomTypeId, roomType.id))
    .where(and(eq(booking.guestId, guestId), eq(roomType.listingId, listingId), confirmedBookingsDuring())).limit(1);
}

export async function findGuestCheckout(db: BookingReader, guestId: string, checkoutId: string) {
  const [existing] = await db.select().from(booking)
    .where(and(eq(booking.guestId, guestId), eq(booking.checkoutId, checkoutId)));
  return existing;
}

export function confirmedBookingsDuring(dates?: BookingDates) {
  const overlaps = dates && and(lt(booking.checkIn, dates.checkOut), gt(booking.checkOut, dates.checkIn));
  return and(isNull(booking.cancelledAt), overlaps);
}

export function findConfirmedRoomBookings(tx: DatabaseTransaction, roomTypeId: string, dates?: BookingDates) {
  return tx.select({ checkIn: booking.checkIn, checkOut: booking.checkOut }).from(booking)
    .where(and(eq(booking.roomTypeId, roomTypeId), confirmedBookingsDuring(dates)));
}

export async function insertBooking(tx: DatabaseTransaction, values: typeof booking.$inferInsert) {
  const [saved] = await tx.insert(booking).values(values)
    .onConflictDoNothing({ target: [booking.guestId, booking.checkoutId] }).returning();
  return saved;
}

export async function markBookingCancelled(tx: DatabaseTransaction, id: string, cancelledAt: Date) {
  const [cancelled] = await tx.update(booking).set({ cancelledAt }).where(eq(booking.id, id)).returning();
  return cancelled;
}
