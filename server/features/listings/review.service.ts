import type { ListingReviews, ReviewInput } from "../../../shared/reviews.ts";
import { hotelCalendarDate } from "../../../shared/stay-dates.ts";
import type { Database } from "../../db/database.ts";
import { HttpError } from "../../http/http-error.ts";
import { hasCompletedStay } from "../bookings/booking.repository.ts";
import { findListing, lockListing } from "./listing.repository.ts";
import type { ListingRow } from "./listing.repository.ts";
import { hasGuestReview, insertReview, listReviews, reviewSummary } from "./review.repository.ts";

export function createReviewService(db: Database, now: () => Date) {
  async function viewer(reader: Pick<Database, "select">, listing: ListingRow, guestId?: string): Promise<ListingReviews["viewer"]> {
    if (!guestId) return "sign-in";
    if (await hasGuestReview(reader, listing.id, guestId)) return "reviewed";
    if (!listing.timeZone) return "stay-required";
    const completed = await hasCompletedStay(reader, guestId, listing.id, hotelCalendarDate(now(), listing.timeZone));
    return completed ? "eligible" : "stay-required";
  }

  return {
    async list(listingId: string, guestId?: string): Promise<ListingReviews> {
      const listing = await findListing(db, listingId, "guest");
      if (!listing) throw new HttpError(404, "Hotel Listing not found.");
      const [summary, entries, reviewViewer] = await Promise.all([
        reviewSummary(db, listingId), listReviews(db, listingId), viewer(db, listing, guestId),
      ]);
      return { ...summary, entries, viewer: reviewViewer };
    },

    async create(listingId: string, guestId: string, input: ReviewInput) {
      return db.transaction(async (tx) => {
        const listing = await lockListing(tx, listingId);
        if (listing?.status !== "published") throw new HttpError(404, "Hotel Listing not found.");
        const eligibility = await viewer(tx, listing, guestId);
        if (eligibility === "reviewed") throw new HttpError(409, "You have already reviewed this hotel.");
        if (eligibility !== "eligible") throw new HttpError(403, "You can review this hotel after a completed booking.");
        const created = await insertReview(tx, listingId, guestId, input);
        if (!created) throw new HttpError(409, "You have already reviewed this hotel.");
        return created;
      });
    },
  };
}
