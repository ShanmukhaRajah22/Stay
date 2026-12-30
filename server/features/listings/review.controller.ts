import type { RequestHandler } from "express";
import { createReview } from "../../../shared/reviews.ts";
import { HttpError } from "../../http/http-error.ts";
import { requireSameOrigin, uuidParam } from "../../http/request.ts";
import type { createAccountController } from "../accounts/account.controller.ts";
import type { createReviewService } from "./review.service.ts";

type ReviewAccounts = Pick<ReturnType<typeof createAccountController>, "readAccount" | "requireAccount">;

export function createReviewController(service: ReturnType<typeof createReviewService>, origin: string, accounts: ReviewAccounts) {
  const list: RequestHandler = async (request, response) => {
    response.set("Cache-Control", "private, no-store");
    const account = await accounts.readAccount(request);
    response.json(await service.list(uuidParam(request.params.id, "Hotel Listing not found."), account?.id));
  };

  const create: RequestHandler = async (request, response) => {
    requireSameOrigin(request, origin);
    const account = await accounts.requireAccount(request, response);
    if (!account) return;
    const input = createReview.safeParse(request.body);
    if (!input.success) throw new HttpError(422, input.error.issues[0].message);
    const review = await service.create(uuidParam(request.params.id, "Hotel Listing not found."), account.id, input.data);
    response.status(201).json(review);
  };
  return { list, create };
}
