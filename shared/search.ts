import { z } from "zod";
import { stayDates } from "./bookings.ts";
import { amenities, listingSummary, maxNightlyRatePaise, roomTypeFields } from "./listings.ts";

export const hotelsPerPage = 9;
const amenity = z.enum(Object.keys(amenities) as (keyof typeof amenities)[]);
const positiveInteger = z.number().int().min(1).max(2_147_483_647);

export const searchFilters = z.strictObject({
  location: z.string().trim().min(1).max(100)
    .refine((location) => !location.includes("\0"), "Enter a valid location.").optional(),
  amenities: z.array(amenity).max(Object.keys(amenities).length).default([]),
  dates: stayDates.optional(),
  maxNightlyRatePaise: positiveInteger.max(maxNightlyRatePaise).optional(),
  partySize: positiveInteger.optional(),
  beachView: z.literal(true).optional(),
});

const wholeNumber = z.string().regex(/^\d{1,10}$/, "Enter a positive whole number.").transform(Number);
const nightlyRateInInr = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Enter a nightly budget in rupees with up to two decimal places.")
  .transform((rate) => Math.round(Number(rate) * 100));
const searchRequest = z.object({ filters: searchFilters, page: positiveInteger });
const searchQuery = z.strictObject({
  location: z.string().trim().optional(),
  amenity: z.array(amenity).optional(),
  checkIn: z.string().optional(),
  checkOut: z.string().optional(),
  maxRate: nightlyRateInInr.optional(),
  partySize: wholeNumber.optional(),
  beachView: z.literal("true").transform(() => true as const).optional(),
  page: wholeNumber.optional(),
}).refine(({ checkIn, checkOut }) => (checkIn === undefined) === (checkOut === undefined),
  "Enter both check-in and check-out dates to check availability.")
  .transform(({ location, amenity, checkIn, checkOut, maxRate, partySize, beachView, page }): z.input<typeof searchRequest> => ({
    filters: {
      location: location || undefined, amenities: amenity && [...new Set(amenity)],
      dates: checkIn !== undefined && checkOut !== undefined ? { checkIn, checkOut } : undefined,
      maxNightlyRatePaise: maxRate, partySize, beachView,
    },
    page: page ?? 1,
  })).pipe(searchRequest);

export function parseSearchQuery(params: URLSearchParams) {
  const query: Record<string, string | string[]> = Object.create(null);
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key);
    query[key] = key === "amenity" || values.length > 1 ? values : values[0];
  }
  return searchQuery.safeParse(query);
}

export const searchHotel = listingSummary.omit({ status: true }).extend({
  roomTypes: z.array(roomTypeFields.pick({ name: true, nightlyRatePaise: true, maxPartySize: true, beachView: true }).extend({ id: z.uuid() })),
});

export const searchResults = z.object({
  hotels: z.array(searchHotel).max(hotelsPerPage),
  page: positiveInteger,
  totalPages: positiveInteger,
  total: z.number().int().nonnegative(),
  availabilityChecked: z.boolean(),
});

export type SearchFilters = z.output<typeof searchFilters>;
export type SearchHotel = z.infer<typeof searchHotel>;
export type SearchResults = z.infer<typeof searchResults>;

export function searchParamsForFilters(filters: SearchFilters) {
  const params = new URLSearchParams();
  if (filters.location) params.set("location", filters.location);
  if (filters.dates) {
    params.set("checkIn", filters.dates.checkIn);
    params.set("checkOut", filters.dates.checkOut);
  }
  if (filters.maxNightlyRatePaise !== undefined) params.set("maxRate", String(filters.maxNightlyRatePaise / 100));
  if (filters.partySize !== undefined) params.set("partySize", String(filters.partySize));
  for (const item of filters.amenities) params.append("amenity", item);
  if (filters.beachView) params.set("beachView", "true");
  return params;
}
