import { z } from "zod";

export const maxReviewLength = 1000;
const rating = z.number().int().min(1, "Choose a rating from 1 to 5 stars.").max(5);

export const createReview = z.strictObject({
  rating,
  comment: z.string().trim().min(1, "Write a review before submitting.").max(maxReviewLength)
    .refine((comment) => !comment.includes("\0"), "The review contains an unsupported character."),
});

export const listingReviews = z.object({
  average: z.number().min(1).max(5).nullable(),
  count: z.number().int().nonnegative(),
  viewer: z.enum(["sign-in", "stay-required", "eligible", "reviewed"]),
  entries: z.array(createReview.extend({ id: z.uuid(), date: z.iso.date(), sample: z.boolean() })),
});

export type ReviewInput = z.infer<typeof createReview>;
export type ListingReviews = z.infer<typeof listingReviews>;
