import { boolean, check, date, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { accountRoles } from "../../shared/account-forms.ts";
import { hotelListing, roomType } from "./listing-schema.ts";
export { hotelListing, listingPhoto, listingStatus, roomType } from "./listing-schema.ts";

// Better Auth uses these four tables for password accounts and database sessions.
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role", { enum: accountRoles }).notNull().default("guest"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [check("user_role_check", sql`${table.role} in ('guest', 'site-admin')`)]);

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (table) => [index("session_user_id_idx").on(table.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("account_user_id_idx").on(table.userId),
  unique("account_provider_account_unique").on(table.providerId, table.accountId),
]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index("verification_identifier_idx").on(table.identifier)]);

export const booking = pgTable("booking", {
  id: uuid("id").primaryKey().defaultRandom(),
  checkoutId: uuid("checkout_id").notNull(),
  guestId: text("guest_id").notNull().references(() => user.id),
  roomTypeId: uuid("room_type_id").notNull().references(() => roomType.id),
  hotelName: text("hotel_name").notNull(),
  roomTypeName: text("room_type_name").notNull(),
  checkIn: date("check_in").notNull(),
  checkOut: date("check_out").notNull(),
  partySize: integer("party_size").notNull(),
  nightlyRatePaise: integer("nightly_rate_paise").notNull(),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("booking_guest_checkout_unique").on(table.guestId, table.checkoutId),
  index("booking_room_nights_idx").on(table.roomTypeId, table.checkIn, table.checkOut),
  check("booking_dates_in_order", sql`${table.checkIn} < ${table.checkOut}`),
  check("booking_party_size_positive", sql`${table.partySize} > 0`),
  check("booking_nightly_rate_positive", sql`${table.nightlyRatePaise} > 0`),
]);

export const listingReview = pgTable("listing_review", {
  id: uuid("id").primaryKey().defaultRandom(),
  listingId: uuid("listing_id").notNull().references(() => hotelListing.id, { onDelete: "cascade" }),
  guestId: text("guest_id").references(() => user.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  comment: text("comment").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("listing_review_guest_unique").on(table.listingId, table.guestId),
  index("listing_review_recent_idx").on(table.listingId, table.createdAt),
  check("listing_review_rating_range", sql`${table.rating} between 1 and 5`),
  check("listing_review_comment_length", sql`char_length(${table.comment}) between 1 and 1000`),
]);
