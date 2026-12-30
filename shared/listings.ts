import { z } from "zod";
import { hotelTimeZone } from "./stay-dates.ts";

export const listingName = z.string().trim().min(1, "Enter the hotel name.").max(120);
export const createListingDraft = z.object({ name: listingName }).strict();
export const listingStatuses = ["draft", "published", "archived"] as const;

export const amenities = {
  wifi: "Wi-Fi", parking: "Parking", breakfast: "Breakfast", pool: "Swimming pool",
  "air-conditioning": "Air conditioning", restaurant: "Restaurant",
} as const;

export const photoTypes = ["image/jpeg", "image/png", "image/webp"] as const;
export const maxPhotoBytes = 5 * 1024 * 1024;
export const photosPerListing = 3;
export const minRoomTypes = 2;
export const maxRoomTypes = 4;
export const minRoomCapacity = 10;
export const maxNightlyRatePaise = 2_147_483_647;

export const mapPin = z.object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) }).strict();
export const roomTypeFields = z.object({
  name: z.string().trim().min(1, "Enter a name for each Room Type.").max(80),
  capacity: z.number().int().min(1).max(2_147_483_647),
  maxPartySize: z.number().int().min(1).max(2_147_483_647),
  nightlyRatePaise: z.number().int().min(1).max(maxNightlyRatePaise),
  beachView: z.boolean(),
}).strict();
export const updatePublishedRoomType = roomTypeFields.pick({ nightlyRatePaise: true }).extend({
  capacity: roomTypeFields.shape.capacity.min(minRoomCapacity, `Offer at least ${minRoomCapacity} rooms for each Room Type.`),
}).partial().refine((input) => input.capacity !== undefined || input.nightlyRatePaise !== undefined,
  "Change the Room Capacity or Nightly Rate.");

const amenityList = z.array(z.enum(Object.keys(amenities) as (keyof typeof amenities)[])).max(Object.keys(amenities).length);
const roomTypeList = z.array(roomTypeFields).max(maxRoomTypes);
export const saveListingDraft = z.object({
  name: listingName,
  city: z.string().trim().max(100),
  address: z.string().trim().max(300),
  timeZone: hotelTimeZone.optional(),
  pin: mapPin.nullable(),
  amenities: amenityList.refine((items) => new Set(items).size === items.length, "Choose each Amenity once."),
  roomTypes: roomTypeList.refine((rooms) => new Set(rooms.map((room) => room.name.toLowerCase())).size === rooms.length, "Give each Room Type a distinct name."),
}).strict();

const listingImageUrl = z.union([z.url({ protocol: /^https$/ }), z.string().regex(/^\/images\/stay\/[a-z-]+\.webp$/)]);
export const listingSummary = z.object({
  id: z.uuid(), name: z.string(), status: z.enum(listingStatuses), city: z.string(), address: z.string(), coverUrl: listingImageUrl.nullable(),
});
export const listingPhotoView = z.object({
  id: z.uuid(),
  url: z.union([listingImageUrl, z.string().startsWith("/api/admin/listings/")]),
});
export const listingDetail = listingSummary.omit({ coverUrl: true }).extend({
  timeZone: hotelTimeZone.nullable(),
  pin: mapPin.nullable(), amenities: amenityList, photos: z.array(listingPhotoView), roomTypes: z.array(roomTypeFields.extend({ id: z.uuid() })),
});

export type MapPin = z.infer<typeof mapPin>;
export type ListingSummary = z.infer<typeof listingSummary>;
export type ListingDetail = z.infer<typeof listingDetail>;
export type RoomTypeFields = z.infer<typeof roomTypeFields>;
export type PublishedRoomTypeUpdate = z.infer<typeof updatePublishedRoomType>;
export type SaveListingDraft = z.infer<typeof saveListingDraft>;
