import { boolean, doublePrecision, integer, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { listingStatuses } from "../../shared/listings.ts";
import type { SaveListingDraft } from "../../shared/listings.ts";
import { defaultHotelTimeZone } from "../../shared/stay-dates.ts";

export const listingStatus = pgEnum("listing_status", listingStatuses);

export const hotelListing = pgTable("hotel_listing", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  status: listingStatus("status").notNull().default("draft"),
  city: text("city").notNull().default(""),
  address: text("address").notNull().default(""),
  timeZone: text("time_zone").default(defaultHotelTimeZone),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  amenities: text("amenities").array().$type<SaveListingDraft["amenities"]>().notNull().default([]),
});

export const listingPhoto = pgTable("listing_photo", {
  id: uuid("id").primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => hotelListing.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  assetId: text("asset_id").notNull().unique(),
  url: text("url").notNull(),
}, (table) => [unique("listing_photo_position_unique").on(table.listingId, table.position)]);

export const roomType = pgTable("room_type", {
  id: uuid("id").primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => hotelListing.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  name: text("name").notNull(),
  capacity: integer("capacity").notNull(),
  maxPartySize: integer("max_party_size").notNull(),
  nightlyRatePaise: integer("nightly_rate_paise").notNull(),
  beachView: boolean("beach_view").notNull().default(false),
}, (table) => [unique("room_type_position_unique").on(table.listingId, table.position)]);
