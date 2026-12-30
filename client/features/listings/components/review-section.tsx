import { BadgeCheck, Star } from "lucide-react";
import { Link, useFetcher } from "react-router-dom";
import { maxReviewLength } from "../../../../shared/reviews.ts";
import type { ListingReviews } from "../../../../shared/reviews.ts";
import { Button } from "../../../components/ui/index.ts";
import { formatStayDate } from "../../../lib/stay-format.ts";
import { accountPage } from "../../accounts/account.data.ts";
import type { submitListingReview } from "../listing.data.ts";

const ratings = [1, 2, 3, 4, 5];

export function ReviewSection({ listingId, reviews }: { listingId: string; reviews: ListingReviews | null }) {
  const review = useFetcher<typeof submitListingReview>();
  return (
    <section id="reviews" aria-labelledby="reviews-heading" className="grid scroll-mt-6 gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="reviews-heading" className="font-display text-4xl sm:text-5xl">Guest reviews</h2>
          {reviews && <p className="mt-1 text-sm text-stone-600">{reviews.count === 0 ? "No verified reviews yet." : `${reviews.count} verified ${reviews.count === 1 ? "review" : "reviews"}`}</p>}
        </div>
        {reviews?.average != null && <p className="flex items-center gap-2 rounded-full bg-linen px-3 py-1.5 text-sm font-bold text-brand-dark">
          <Star className="size-4 fill-current" aria-hidden="true" />{reviews.average.toFixed(1)} / 5
        </p>}
      </div>
      {!reviews && <p className="text-sm text-stone-600">Reviews are temporarily unavailable. Reload the page to try again.</p>}
      {reviews && reviews.entries.length > 0 && <ul aria-label="Recent reviews" className="grid gap-3">
        {reviews.entries.map((entry) => (
          <li key={entry.id} className="rounded-2xl border border-stone-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600">
              <p className="flex items-center gap-1.5 font-bold text-brand-dark">
                {!entry.sample && <BadgeCheck className="size-4" aria-hidden="true" />}
                {entry.sample ? "Sample review" : "Verified booking"}
              </p>
              <time dateTime={entry.date}>{formatStayDate(entry.date)}</time>
            </div>
            <p className="mt-3 flex gap-1 text-brand">
              <span className="sr-only">{entry.rating} out of 5 stars</span>
              {ratings.map((rating) => <Star key={rating} aria-hidden="true" className={`size-4 ${rating <= entry.rating ? "fill-current" : "text-stone-300"}`} />)}
            </p>
            <p className="mt-3 text-sm leading-relaxed wrap-anywhere whitespace-pre-line text-ink">{entry.comment}</p>
          </li>
        ))}
      </ul>}
      {review.data?.saved && <p role="status" className="rounded-xl bg-linen px-4 py-3 text-sm font-semibold text-brand-dark">Thanks for sharing your review.</p>}
      {reviews?.viewer === "eligible" && !review.data?.saved && <review.Form method="post" className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-5">
        <h3 className="text-lg font-bold">Write a review</h3>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Your rating</legend>
          <div className="flex w-fit gap-1 text-stone-400">
            {ratings.map((rating) => (
              <label key={rating} className="grid size-10 cursor-pointer place-items-center rounded-lg has-checked:text-brand has-focus-visible:outline-2 has-focus-visible:outline-brand hover:text-brand [&:has(~label_input:checked)]:text-brand [&:has(~label:hover)]:text-brand">
                <input required type="radio" name="rating" value={rating} className="sr-only" aria-label={`${rating} ${rating === 1 ? "star" : "stars"}`} />
                <Star className="size-6 fill-current" aria-hidden="true" />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grid gap-2">
          <label htmlFor="review-comment" className="text-sm font-semibold">Your review</label>
          <textarea id="review-comment" name="comment" required maxLength={maxReviewLength} rows={4} className="w-full rounded-xl border border-stone-300 px-3 py-2 focus-visible:outline-2 focus-visible:outline-brand" />
        </div>
        {review.data?.error && <p role="alert" className="text-sm text-red-800">{review.data.error}</p>}
        <div className="sm:justify-self-start"><Button type="submit" disabled={review.state !== "idle"}>{review.state === "idle" ? "Post review" : "Posting…"}</Button></div>
      </review.Form>}
      {reviews?.viewer === "sign-in" && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-linen p-5 text-sm">
        <p>Have a booking here? Sign in to share your experience.</p>
        <Link to={accountPage("/sign-in", `/hotels/${listingId}#reviews`)} className="font-bold text-brand underline underline-offset-4">Sign in to review</Link>
      </div>}
      {reviews?.viewer === "stay-required" && <p className="text-sm text-stone-600">You can write a review once you have a confirmed booking at this hotel.</p>}
      {reviews?.viewer === "reviewed" && !review.data?.saved && <p className="text-sm text-stone-600">You’ve already reviewed this hotel.</p>}
    </section>
  );
}
