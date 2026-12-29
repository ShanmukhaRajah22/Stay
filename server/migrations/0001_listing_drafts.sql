CREATE TYPE "public"."listing_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TABLE "hotel_listing" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"status" "listing_status" DEFAULT 'draft' NOT NULL
);
