import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import { Router, json } from "express";
import type { ErrorRequestHandler, Request, Response } from "express";
import { z } from "zod";
import { createBooking, stayPrice } from "../shared/bookings.ts";
import type { BookingInput } from "../shared/bookings.ts";
import { hotelCalendarDate } from "../shared/stay-dates.ts";
import type { Database } from "./database.ts";
import { hotelListing, roomType } from "./listing-schema.ts";
import { booking } from "./schema.ts";

type BookingRow = typeof booking.$inferSelect;
type BookingReader = Pick<Database, "select">;
type BookingTransaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type RequireAccount = (request: Request, response: Response) => Promise<{ id: string } | undefined>;
type BookingDates = Pick<BookingInput, "checkIn" | "checkOut">;
const idSchema = z.uuid();

class BookingError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function findBookableRoom(db: BookingReader, id: string) {
  const [room] = await db.select({
    hotelId: hotelListing.id, hotelName: hotelListing.name, timeZone: hotelListing.timeZone,
    roomTypeId: roomType.id, roomTypeName: roomType.name, capacity: roomType.capacity,
    maxPartySize: roomType.maxPartySize, nightlyRatePaise: roomType.nightlyRatePaise,
  }).from(roomType).innerJoin(hotelListing, eq(roomType.listingId, hotelListing.id))
    .where(and(eq(roomType.id, id), eq(hotelListing.status, "published")));
  if (!room) throw new BookingError(404, "This Room Type is not available to book.");
  if (!room.timeZone) throw new BookingError(409, "This hotel needs to set its time zone before it can accept bookings.");
  return { ...room, timeZone: room.timeZone };
}

function bookingSummary(row: BookingRow) {
  const { id, hotelName, roomTypeName, checkIn, checkOut, partySize, nightlyRatePaise } = row;
  return {
    id, hotelName, roomTypeName, checkIn, checkOut, partySize, nightlyRatePaise,
    ...stayPrice(checkIn, checkOut, nightlyRatePaise), status: row.cancelledAt ? "cancelled" as const : "confirmed" as const,
  };
}

async function findOwnedBooking(db: BookingReader, guestId: string, id: string) {
  const [owned] = await db.select({ row: booking, timeZone: hotelListing.timeZone }).from(booking)
    .innerJoin(roomType, eq(booking.roomTypeId, roomType.id))
    .innerJoin(hotelListing, eq(roomType.listingId, hotelListing.id))
    .where(and(eq(booking.id, id), eq(booking.guestId, guestId)));
  if (!owned) throw new BookingError(404, "Booking not found.");
  return owned;
}

function canCancelBooking(row: BookingRow, timeZone: string | null, now: Date) {
  return !row.cancelledAt && timeZone !== null && hotelCalendarDate(now, timeZone) < row.checkIn;
}

async function lockRoomType(tx: BookingTransaction, id: string) {
  await tx.select({ id: roomType.id }).from(roomType).where(eq(roomType.id, id)).for("update");
}

async function cancelBooking(db: Database, guestId: string, id: string, now: () => Date) {
  return db.transaction(async (tx) => {
    const owned = await findOwnedBooking(tx, guestId, id);
    await lockRoomType(tx, owned.row.roomTypeId);
    // The lock may have waited for another request to cancel this Booking.
    const { row, timeZone } = await findOwnedBooking(tx, guestId, id);
    if (row.cancelledAt) return row;

    const cancelledAt = now();
    if (!canCancelBooking(row, timeZone, cancelledAt)) {
      throw new BookingError(409, "You can only cancel before the hotel's check-in date.");
    }
    const [cancelled] = await tx.update(booking).set({ cancelledAt }).where(eq(booking.id, id)).returning();
    return cancelled;
  }, { isolationLevel: "read committed" });
}

async function findCheckout(db: BookingReader, guestId: string, input: BookingInput) {
  const [existing] = await db.select().from(booking)
    .where(and(eq(booking.guestId, guestId), eq(booking.checkoutId, input.checkoutId)));
  if (existing && (
    existing.roomTypeId !== input.roomTypeId || existing.checkIn !== input.checkIn || existing.checkOut !== input.checkOut
    || existing.partySize !== input.partySize || existing.nightlyRatePaise !== input.expectedNightlyRatePaise
  )) {
    throw new BookingError(409, "This checkout already confirmed a Booking. Open My bookings before you start another.");
  }
  return existing;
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

async function reserveRoom(db: Database, guestId: string, input: BookingInput, now: () => Date) {
  return db.transaction(async (tx) => {
    // A separate availability query after this lock sees the previous transaction's Booking.
    await lockRoomType(tx, input.roomTypeId);
    const previous = await findCheckout(tx, guestId, input);
    if (previous) return { row: previous, created: false };

    const room = await findBookableRoom(tx, input.roomTypeId);
    if (input.checkIn < hotelCalendarDate(now(), room.timeZone)) {
      throw new BookingError(422, "Check-in cannot be before today's date at the hotel.");
    }
    if (input.partySize > room.maxPartySize) {
      throw new BookingError(422, `This Room Type allows up to ${room.maxPartySize} guests.`);
    }
    if (input.expectedNightlyRatePaise !== room.nightlyRatePaise) {
      throw new BookingError(409, "The nightly rate changed. Review the updated price before booking.");
    }

    const overlapping = await tx.select({ checkIn: booking.checkIn, checkOut: booking.checkOut }).from(booking)
      .where(and(eq(booking.roomTypeId, input.roomTypeId), isNull(booking.cancelledAt),
        lt(booking.checkIn, input.checkOut), gt(booking.checkOut, input.checkIn)));
    if (!hasRoomOnEveryNight(input, overlapping, room.capacity)) {
      throw new BookingError(409, "This Room Type is sold out for at least one of those nights. Try different dates or another room.");
    }

    const [saved] = await tx.insert(booking).values({
      checkoutId: input.checkoutId, guestId, roomTypeId: room.roomTypeId, hotelName: room.hotelName,
      roomTypeName: room.roomTypeName, checkIn: input.checkIn, checkOut: input.checkOut, partySize: input.partySize,
      nightlyRatePaise: room.nightlyRatePaise,
    }).onConflictDoNothing({ target: [booking.guestId, booking.checkoutId] }).returning();
    if (saved) return { row: saved, created: true };

    // A concurrent request with this key may have targeted a different Room Type.
    const replay = await findCheckout(tx, guestId, input);
    if (replay) return { row: replay, created: false };
    throw new Error("The previous checkout could not be read.");
  }, { isolationLevel: "read committed" });
}

function validId(value: string) {
  if (!idSchema.safeParse(value).success) throw new BookingError(404, "Booking or Room Type not found.");
  return value;
}

function requireSameOrigin(request: Request, origin: string) {
  if (request.get("Origin") !== origin) throw new BookingError(403, "This request must come from Stay.");
}

export function bookingRoutes(db: Database, origin: string, requireAccount: RequireAccount, now: () => Date) {
  const router = Router();
  router.get("/checkout/:roomTypeId", async (request, response) => {
    if (!await requireAccount(request, response)) return;
    const { capacity: _capacity, ...room } = await findBookableRoom(db, validId(request.params.roomTypeId));
    response.json({ ...room, today: hotelCalendarDate(now(), room.timeZone) });
  });

  router.post("/", json({ limit: "8kb" }), async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    requireSameOrigin(request, origin);
    const input = createBooking.safeParse(request.body);
    if (!input.success) throw new BookingError(422, input.error.issues[0].message);

    const result = await reserveRoom(db, account.id, input.data, now);
    response.status(result.created ? 201 : 200).json(bookingSummary(result.row));
  });

  router.post("/:id/cancel", async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    requireSameOrigin(request, origin);
    const row = await cancelBooking(db, account.id, validId(request.params.id), now);
    response.json(bookingSummary(row));
  });

  router.get("/", async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    const rows = await db.select().from(booking).where(eq(booking.guestId, account.id))
      .orderBy(desc(booking.createdAt), desc(booking.id));
    response.json(rows.map(bookingSummary));
  });

  router.get("/:id", async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    const { row, timeZone } = await findOwnedBooking(db, account.id, validId(request.params.id));
    response.json({ ...bookingSummary(row), canCancel: canCancelBooking(row, timeZone, now()) });
  });

  const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (error instanceof BookingError) {
      response.status(error.status).json({ message: error.message });
      return;
    }
    if (typeof error === "object" && error !== null && "type" in error) {
      if (error.type === "entity.parse.failed") {
        response.status(400).json({ message: "The Booking request is not valid JSON." });
        return;
      }
      if (error.type === "entity.too.large") {
        response.status(413).json({ message: "The Booking request is too large." });
        return;
      }
    }
    next(error);
  };
  router.use(handleError);
  return router;
}
