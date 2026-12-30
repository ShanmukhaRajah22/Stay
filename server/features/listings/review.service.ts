import type { ListingReviews, ReviewInput } from "../../../shared/reviews.ts";
import type { Database } from "../../db/database.ts";
import { HttpError } from "../../http/http-error.ts";
import { confirmedBookingsAtHotel } from "../bookings/booking.repository.ts";
import { findListing, lockListing } from "./listing.repository.ts";
import { hasGuestReview, insertReview, listReviews, reviewSummary } from "./review.repository.ts";

export function createReviewService(db: Database) {
  async function viewer(reader: Pick<Database, "select">, listingId: string, guestId?: string): Promise<ListingReviews["viewer"]> {
    if (!guestId) return "sign-in";
    const [booking] = await confirmedBookingsAtHotel(reader, guestId, listingId);
    if (!booking) return "stay-required";
    return await hasGuestReview(reader, listingId, guestId) ? "reviewed" : "eligible";
  }

  return {
    async list(listingId: string, guestId?: string): Promise<ListingReviews> {
      return db.transaction(async (tx) => {
        if (!await findListing(tx, listingId, "guest")) throw new HttpError(404, "Hotel Listing not found.");
        const summary = await reviewSummary(tx, listingId);
        const entries = await listReviews(tx, listingId);
        return { ...summary, entries, viewer: await viewer(tx, listingId, guestId) };
      }, { isolationLevel: "repeatable read", accessMode: "read only" });
    },

    async create(listingId: string, guestId: string, input: ReviewInput) {
      return db.transaction(async (tx) => {
        const listing = await lockListing(tx, listingId);
        if (listing?.status !== "published") throw new HttpError(404, "Hotel Listing not found.");
        const eligibility = await viewer(tx, listingId, guestId);
        if (eligibility === "reviewed") throw new HttpError(409, "You have already reviewed this hotel.");
        if (eligibility !== "eligible") throw new HttpError(403, "You need a confirmed booking to review this hotel.");
        const created = await insertReview(tx, listingId, guestId, input);
        if (!created) throw new HttpError(409, "You have already reviewed this hotel.");
        return created;
      });
    },
  };
}
