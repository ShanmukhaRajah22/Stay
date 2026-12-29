CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"checkout_id" uuid NOT NULL,
	"guest_id" text NOT NULL,
	"room_type_id" uuid NOT NULL,
	"hotel_name" text NOT NULL,
	"room_type_name" text NOT NULL,
	"check_in" date NOT NULL,
	"check_out" date NOT NULL,
	"party_size" integer NOT NULL,
	"nightly_rate_paise" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_guest_checkout_unique" UNIQUE("guest_id","checkout_id"),
	CONSTRAINT "booking_dates_in_order" CHECK ("booking"."check_in" < "booking"."check_out"),
	CONSTRAINT "booking_party_size_positive" CHECK ("booking"."party_size" > 0),
	CONSTRAINT "booking_nightly_rate_positive" CHECK ("booking"."nightly_rate_paise" > 0)
);
--> statement-breakpoint
ALTER TABLE "hotel_listing" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "hotel_listing" ALTER COLUMN "time_zone" SET DEFAULT 'Asia/Kolkata';--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_guest_id_user_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_room_type_id_room_type_id_fk" FOREIGN KEY ("room_type_id") REFERENCES "public"."room_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_room_nights_idx" ON "booking" USING btree ("room_type_id","check_in","check_out");
