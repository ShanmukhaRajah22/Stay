import { and, arrayContains, asc, eq, gt, gte, ilike, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { SearchFilters } from "../../../shared/search.ts";
import type { Database } from "../../db/database.ts";
import { hotelListing, listingPhoto, roomType } from "../../db/listing-schema.ts";
import { booking } from "../../db/schema.ts";

export function findSearchRooms(db: Database, filters: SearchFilters) {
  const cover = db.select({ url: listingPhoto.url }).from(listingPhoto)
    .where(eq(listingPhoto.listingId, hotelListing.id)).orderBy(asc(listingPhoto.position)).limit(1);
  // Treat SQL wildcard characters as literal characters in the guest's location.
  const location = filters.location && `%${filters.location.replace(/[\\%_]/g, "\\$&")}%`;
  const dates = filters.dates;
  const overlappingBooking = dates ? and(
    eq(booking.roomTypeId, roomType.id), isNull(booking.cancelledAt),
    lt(booking.checkIn, dates.checkOut), gt(booking.checkOut, dates.checkIn),
  ) : sql`false`;

  return db.select({
    hotel: {
      id: hotelListing.id, name: hotelListing.name, city: hotelListing.city, address: hotelListing.address,
      coverUrl: sql<string | null>`(${cover})`, timeZone: hotelListing.timeZone,
    },
    room: {
      id: roomType.id, name: roomType.name, nightlyRatePaise: roomType.nightlyRatePaise,
      maxPartySize: roomType.maxPartySize, beachView: roomType.beachView, capacity: roomType.capacity,
    },
    stay: { checkIn: booking.checkIn, checkOut: booking.checkOut },
  }).from(hotelListing)
    .innerJoin(roomType, eq(roomType.listingId, hotelListing.id))
    .leftJoin(booking, overlappingBooking)
    .where(and(
      eq(hotelListing.status, "published"),
      location ? or(ilike(hotelListing.city, location), ilike(hotelListing.address, location)) : undefined,
      filters.amenities.length ? arrayContains(hotelListing.amenities, filters.amenities) : undefined,
      filters.maxNightlyRatePaise === undefined ? undefined : lte(roomType.nightlyRatePaise, filters.maxNightlyRatePaise),
      filters.partySize === undefined ? undefined : gte(roomType.maxPartySize, filters.partySize),
      filters.beachView ? eq(roomType.beachView, true) : undefined,
    ))
    .orderBy(asc(hotelListing.name), asc(hotelListing.id), asc(roomType.position));
}
