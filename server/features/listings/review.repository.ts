import { and, asc, avg, count, desc, eq, exists, isNull, or } from "drizzle-orm";
import type { ReviewInput } from "../../../shared/reviews.ts";
import type { Database, DatabaseTransaction } from "../../db/database.ts";
import { listingReview } from "../../db/schema.ts";
import { confirmedBookingsAtHotel } from "../bookings/booking.repository.ts";

type ReviewReader = Pick<Database, "select">;

export async function reviewSummary(db: ReviewReader, listingId: string) {
  const [summary] = await db.select({ average: avg(listingReview.rating), count: count() }).from(listingReview)
    .where(and(eq(listingReview.listingId, listingId), exists(confirmedBookingsAtHotel(db, listingReview.guestId, listingReview.listingId))));
  return { count: summary.count, average: summary.average === null ? null : Number(summary.average) };
}

export async function listReviews(db: ReviewReader, listingId: string) {
  const sample = isNull(listingReview.guestId);
  const verifiedBooking = exists(confirmedBookingsAtHotel(db, listingReview.guestId, listingReview.listingId));
  const rows = await db.select({
    id: listingReview.id, rating: listingReview.rating, comment: listingReview.comment,
    createdAt: listingReview.createdAt, sample: sample.mapWith(Boolean),
  }).from(listingReview).where(and(eq(listingReview.listingId, listingId), or(sample, verifiedBooking)))
    .orderBy(asc(sample), desc(listingReview.createdAt), desc(listingReview.id)).limit(12);
  return rows.map(({ createdAt, ...review }) => ({ ...review, date: createdAt.toISOString().slice(0, 10) }));
}

export async function hasGuestReview(db: ReviewReader, listingId: string, guestId: string) {
  const [review] = await db.select({ id: listingReview.id }).from(listingReview)
    .where(and(eq(listingReview.listingId, listingId), eq(listingReview.guestId, guestId))).limit(1);
  return Boolean(review);
}

export async function insertReview(tx: DatabaseTransaction, listingId: string, guestId: string, input: ReviewInput) {
  const [created] = await tx.insert(listingReview).values({ listingId, guestId, ...input })
    .onConflictDoNothing({ target: [listingReview.listingId, listingReview.guestId] }).returning({ id: listingReview.id });
  return created;
}
