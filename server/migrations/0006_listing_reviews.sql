CREATE TABLE "listing_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"guest_id" text,
	"rating" integer NOT NULL,
	"comment" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_review_guest_unique" UNIQUE("listing_id","guest_id"),
	CONSTRAINT "listing_review_rating_range" CHECK ("listing_review"."rating" between 1 and 5),
	CONSTRAINT "listing_review_comment_length" CHECK (char_length("listing_review"."comment") between 1 and 1000)
);
--> statement-breakpoint
ALTER TABLE "listing_review" ADD CONSTRAINT "listing_review_listing_id_hotel_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."hotel_listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_review" ADD CONSTRAINT "listing_review_guest_id_user_id_fk" FOREIGN KEY ("guest_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "listing_review_recent_idx" ON "listing_review" USING btree ("listing_id","created_at");