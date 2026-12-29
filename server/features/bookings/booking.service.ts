import { stayPrice } from "../../../shared/bookings.ts";
import type { BookingInput } from "../../../shared/bookings.ts";
import { hotelCalendarDate } from "../../../shared/stay-dates.ts";
import type { Database } from "../../db/database.ts";
import { HttpError } from "../../http/http-error.ts";
import {
  findGuestBooking, findGuestCheckout, findOverlappingBookings, findPublishedRoom, insertBooking,
  listGuestBookings, lockRoomType, markBookingCancelled,
} from "./booking.repository.ts";
import type { BookingDates, BookingReader, BookingRow } from "./booking.repository.ts";

function bookingSummary(row: BookingRow) {
  const { id, hotelName, roomTypeName, checkIn, checkOut, partySize, nightlyRatePaise } = row;
  const status = row.cancelledAt ? "cancelled" : "confirmed";
  return { id, hotelName, roomTypeName, checkIn, checkOut, partySize, nightlyRatePaise, ...stayPrice(checkIn, checkOut, nightlyRatePaise), status };
}

async function bookableRoom(db: BookingReader, id: string) {
  const room = await findPublishedRoom(db, id);
  if (!room) throw new HttpError(404, "This Room Type is not available to book.");
  if (!room.timeZone) throw new HttpError(409, "This hotel needs to set its time zone before it can accept bookings.");
  return { ...room, timeZone: room.timeZone };
}

async function ownedBooking(db: BookingReader, guestId: string, id: string) {
  const owned = await findGuestBooking(db, guestId, id);
  if (!owned) throw new HttpError(404, "Booking not found.");
  return owned;
}

async function matchingCheckout(db: BookingReader, guestId: string, input: BookingInput) {
  const existing = await findGuestCheckout(db, guestId, input.checkoutId);
  if (existing && (
    existing.roomTypeId !== input.roomTypeId || existing.checkIn !== input.checkIn || existing.checkOut !== input.checkOut
    || existing.partySize !== input.partySize || existing.nightlyRatePaise !== input.expectedNightlyRatePaise
  )) {
    throw new HttpError(409, "This checkout already confirmed a Booking. Open My bookings before you start another.");
  }
  return existing;
}

function isBeforeCheckIn(checkIn: string, timeZone: string | null, now: Date) {
  return timeZone !== null && hotelCalendarDate(now, timeZone) < checkIn;
}

function hasRoomOnEveryNight(dates: BookingDates, stays: BookingDates[], capacity: number) {
  const changesByDay = new Map<string, number>();
  for (const stay of stays) {
    const start = stay.checkIn > dates.checkIn ? stay.checkIn : dates.checkIn;
    const end = stay.checkOut < dates.checkOut ? stay.checkOut : dates.checkOut;
    changesByDay.set(start, (changesByDay.get(start) ?? 0) + 1);
    changesByDay.set(end, (changesByDay.get(end) ?? 0) - 1);
  }

  // Check-ins and check-outs on the same date change occupancy together.
  let occupied = 0;
  for (const day of [...changesByDay.keys()].sort()) {
    occupied += changesByDay.get(day) ?? 0;
    if (occupied >= capacity) return false;
  }
  return true;
}

export function createBookingService(db: Database, now: () => Date) {
  return {
    async checkoutRoom(roomTypeId: string) {
      const { capacity: _capacity, ...room } = await bookableRoom(db, roomTypeId);
      return { ...room, today: hotelCalendarDate(now(), room.timeZone) };
    },

    async reserve(guestId: string, input: BookingInput) {
      return db.transaction(async (tx) => {
        // Read availability after taking the lock so it sees the previous committed Booking.
        await lockRoomType(tx, input.roomTypeId);
        const previous = await matchingCheckout(tx, guestId, input);
        if (previous) return { booking: bookingSummary(previous), created: false };

        const room = await bookableRoom(tx, input.roomTypeId);
        if (input.checkIn < hotelCalendarDate(now(), room.timeZone)) {
          throw new HttpError(422, "Check-in cannot be before today's date at the hotel.");
        }
        if (input.partySize > room.maxPartySize) {
          throw new HttpError(422, `This Room Type allows up to ${room.maxPartySize} guests.`);
        }
        if (input.expectedNightlyRatePaise !== room.nightlyRatePaise) {
          throw new HttpError(409, "The nightly rate changed. Review the updated price before booking.");
        }

        const overlapping = await findOverlappingBookings(tx, input.roomTypeId, input);
        if (!hasRoomOnEveryNight(input, overlapping, room.capacity)) {
          throw new HttpError(409, "This Room Type is sold out for at least one of those nights. Try different dates or another room.");
        }

        const saved = await insertBooking(tx, {
          checkoutId: input.checkoutId, guestId, roomTypeId: room.roomTypeId, hotelName: room.hotelName,
          roomTypeName: room.roomTypeName, checkIn: input.checkIn, checkOut: input.checkOut, partySize: input.partySize,
          nightlyRatePaise: room.nightlyRatePaise,
        });
        if (saved) return { booking: bookingSummary(saved), created: true };

        // A concurrent request with this key may have targeted a different Room Type.
        const replay = await matchingCheckout(tx, guestId, input);
        if (replay) return { booking: bookingSummary(replay), created: false };
        throw new Error("The previous checkout could not be read.");
      }, { isolationLevel: "read committed" });
    },

    async cancel(guestId: string, id: string) {
      return db.transaction(async (tx) => {
        const owned = await ownedBooking(tx, guestId, id);
        await lockRoomType(tx, owned.row.roomTypeId);
        // The lock may have waited for another request to cancel this Booking.
        const { row, timeZone } = await ownedBooking(tx, guestId, id);
        const cancelledAt = now();
        if (!isBeforeCheckIn(row.checkIn, timeZone, cancelledAt)) {
          throw new HttpError(409, "You can only cancel before the hotel's check-in date.");
        }
        if (row.cancelledAt) return bookingSummary(row);
        return bookingSummary(await markBookingCancelled(tx, id, cancelledAt));
      }, { isolationLevel: "read committed" });
    },

    async list(guestId: string) {
      return (await listGuestBookings(db, guestId)).map(bookingSummary);
    },

    async detail(guestId: string, id: string) {
      const { row, timeZone } = await ownedBooking(db, guestId, id);
      const canCancel = !row.cancelledAt && isBeforeCheckIn(row.checkIn, timeZone, now());
      return { ...bookingSummary(row), canCancel };
    },
  };
}
