import { z } from "zod";
import { maxNightlyRatePaise } from "./listings.ts";

export const stayDates = z.object({
  checkIn: z.iso.date({ error: "Choose a valid check-in date." }),
  checkOut: z.iso.date({ error: "Choose a valid check-out date." }),
});

export const createBooking = stayDates.extend({
  checkoutId: z.uuid(),
  roomTypeId: z.uuid(),
  partySize: z.number().int().min(1, "Choose at least one guest.").max(2_147_483_647),
  expectedNightlyRatePaise: z.number().int().min(1).max(maxNightlyRatePaise),
}).strict().refine(({ checkIn, checkOut }) => checkOut > checkIn, {
  path: ["checkOut"], message: "Check-out must be after check-in.",
});

export const checkoutRoom = z.object({
  hotelId: z.uuid(), hotelName: z.string(), roomTypeId: z.uuid(), roomTypeName: z.string(),
  maxPartySize: z.number(), nightlyRatePaise: z.number(), timeZone: z.string(), today: z.iso.date(),
});

export const bookingView = stayDates.extend({
  id: z.uuid(), hotelName: z.string(), roomTypeName: z.string(), partySize: z.number(),
  nightlyRatePaise: z.number(), nights: z.number(), totalPaise: z.number(), status: z.literal("confirmed"),
});

export type BookingInput = z.infer<typeof createBooking>;
