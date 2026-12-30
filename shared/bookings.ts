import { z } from "zod";
import { maxNightlyRatePaise } from "./listings.ts";
import { stayNights } from "./stay-dates.ts";

function stayDate(message: string) {
  return z.iso.date({ error: message }).refine((date) => !date.startsWith("0000-"), message);
}

export const stayDates = z.object({
  checkIn: stayDate("Choose a valid check-in date."),
  checkOut: stayDate("Choose a valid check-out date."),
}).refine(({ checkIn, checkOut }) => checkOut > checkIn, {
  path: ["checkOut"], message: "Check-out must be after check-in.",
});

export const createBooking = stayDates.safeExtend({
  checkoutId: z.uuid(),
  roomTypeId: z.uuid(),
  partySize: z.number().int().min(1, "Choose at least one guest.").max(2_147_483_647),
  expectedNightlyRatePaise: z.number().int().min(1).max(maxNightlyRatePaise),
}).strict();

export const checkoutRoom = z.object({
  hotelId: z.uuid(), hotelName: z.string(), roomTypeId: z.uuid(), roomTypeName: z.string(),
  maxPartySize: z.number(), nightlyRatePaise: z.number(), timeZone: z.string(), today: z.iso.date(),
});

export const bookingView = stayDates.safeExtend({
  id: z.uuid(), hotelName: z.string(), roomTypeName: z.string(), partySize: z.number(),
  nightlyRatePaise: z.number(), nights: z.number(), totalPaise: z.number(), status: z.enum(["confirmed", "cancelled"]),
});

export const bookingHistoryItem = bookingView.safeExtend({ canCancel: z.boolean() });
export const bookingDetail = bookingHistoryItem.safeExtend({ reviewHotelId: z.uuid().nullable() });

export type BookingInput = z.infer<typeof createBooking>;
export type BookingView = z.infer<typeof bookingView>;

export function stayPrice(checkIn: string, checkOut: string, nightlyRatePaise: number) {
  const nights = stayNights(checkIn, checkOut);
  return { nights, totalPaise: nights * nightlyRatePaise };
}
