CREATE TABLE "listing_photo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"asset_id" text NOT NULL,
	"url" text NOT NULL,
	CONSTRAINT "listing_photo_asset_id_unique" UNIQUE("asset_id"),
	CONSTRAINT "listing_photo_position_unique" UNIQUE("listing_id","position")
);
--> statement-breakpoint
CREATE TABLE "room_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"capacity" integer NOT NULL,
	"max_party_size" integer NOT NULL,
	"nightly_rate_paise" integer NOT NULL,
	"beach_view" boolean DEFAULT false NOT NULL,
	CONSTRAINT "room_type_position_unique" UNIQUE("listing_id","position")
);
--> statement-breakpoint
ALTER TABLE "hotel_listing" ADD COLUMN "city" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hotel_listing" ADD COLUMN "address" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "hotel_listing" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "hotel_listing" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "hotel_listing" ADD COLUMN "amenities" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
ALTER TABLE "listing_photo" ADD CONSTRAINT "listing_photo_listing_id_hotel_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."hotel_listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_type" ADD CONSTRAINT "room_type_listing_id_hotel_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."hotel_listing"("id") ON DELETE cascade ON UPDATE no action;