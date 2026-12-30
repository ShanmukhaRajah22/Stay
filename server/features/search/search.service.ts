import { hotelsPerPage } from "../../../shared/search.ts";
import type { SearchFilters, SearchHotel, SearchResults } from "../../../shared/search.ts";
import { hotelCalendarDate } from "../../../shared/stay-dates.ts";
import type { Database } from "../../db/database.ts";
import type { BookingDates } from "../bookings/booking.repository.ts";
import { peakRoomOccupancy } from "../bookings/room-occupancy.ts";
import { findSearchRooms } from "./search.repository.ts";

type SearchRow = Awaited<ReturnType<typeof findSearchRooms>>[number];

export function createSearchService(db: Database, now: () => Date) {
  return {
    async search(filters: SearchFilters, requestedPage = 1): Promise<SearchResults> {
      // Read listings, capacities and overlapping Bookings in one database snapshot.
      const matches = await findSearchRooms(db, filters);
      const byRoom = new Map<string, Pick<SearchRow, "hotel" | "room"> & { stays: BookingDates[] }>();
      for (const { hotel, room, stay } of matches) {
        const candidate = byRoom.get(room.id) ?? { hotel, room, stays: [] };
        if (stay) candidate.stays.push(stay);
        byRoom.set(room.id, candidate);
      }

      const { dates } = filters;
      const searchTime = now();
      const hotelsById = new Map<string, SearchHotel>();
      for (const { hotel: { timeZone, ...hotel }, room: { capacity, ...room }, stays } of byRoom.values()) {
        if (dates && (!timeZone || dates.checkIn < hotelCalendarDate(searchTime, timeZone) || peakRoomOccupancy(stays) >= capacity)) continue;
        const existing = hotelsById.get(hotel.id);
        if (existing) existing.roomTypes.push(room);
        else hotelsById.set(hotel.id, { ...hotel, roomTypes: [room] });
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
