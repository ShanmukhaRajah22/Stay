import { hotelsPerPage } from "../../../shared/search.ts";
import type { SearchFilters, SearchHotel, SearchResults } from "../../../shared/search.ts";
import { isCheckInPast } from "../../../shared/stay-dates.ts";
import type { Database } from "../../db/database.ts";
import type { BookingDates } from "../bookings/booking.repository.ts";
import { hasRoomForStay } from "../bookings/room-occupancy.ts";
import { findMatchingRoomTypesWithBookings } from "./search.repository.ts";

type SearchRow = Awaited<ReturnType<typeof findMatchingRoomTypesWithBookings>>[number];

export function createSearchService(db: Database, now: () => Date) {
  return {
    async search(filters: SearchFilters, requestedPage = 1): Promise<SearchResults> {
      // Read listings, capacities and overlapping Bookings in one database snapshot.
      const matches = await findMatchingRoomTypesWithBookings(db, filters);
      const byRoomType = new Map<string, Pick<SearchRow, "hotel" | "roomType"> & { stays: BookingDates[] }>();
      for (const { hotel, roomType, bookedStay } of matches) {
        const candidate = byRoomType.get(roomType.id) ?? { hotel, roomType, stays: [] };
        if (bookedStay) candidate.stays.push(bookedStay);
        byRoomType.set(roomType.id, candidate);
      }

      const { dates } = filters;
      const searchTime = now();
      const hotelsById = new Map<string, SearchHotel>();
      for (const candidate of byRoomType.values()) {
        const { hotel: { timeZone, ...hotel }, roomType: { capacity, ...roomType }, stays } = candidate;
        if (dates && (!timeZone || isCheckInPast(dates.checkIn, timeZone, searchTime) || !hasRoomForStay(dates, stays, capacity))) continue;
        const existing = hotelsById.get(hotel.id);
        if (existing) existing.roomTypes.push(roomType);
        else hotelsById.set(hotel.id, { ...hotel, roomTypes: [roomType] });
      }

      const hotels = [...hotelsById.values()];
      const totalPages = Math.max(1, Math.ceil(hotels.length / hotelsPerPage));
      const page = Math.min(requestedPage, totalPages);
      const start = (page - 1) * hotelsPerPage;
      return {
        hotels: hotels.slice(start, start + hotelsPerPage), page, totalPages,
        total: hotels.length, availabilityChecked: Boolean(dates),
      };
    },
  };
}
