import { Router, json, raw } from "express";
import { maxPhotoBytes, photoTypes } from "../../../shared/listings.ts";
import { requireSameOrigin } from "../../http/request.ts";
import { handleListingError } from "./listing.controller.ts";
import type { createListingController } from "./listing.controller.ts";
import type { createReviewController } from "./review.controller.ts";

type ListingController = ReturnType<typeof createListingController>;

const parseJson = json({ limit: "32kb" });
const parsePhoto = raw({ type: [...photoTypes], limit: maxPhotoBytes, inflate: false });

export function adminListingRoutes(controller: ListingController, origin: string) {
  const router = Router();
  router.use((request, _response, next) => {
    if (request.method !== "GET" && request.method !== "HEAD") requireSameOrigin(request, origin);
    next();
  });
  router.get("/", controller.list("site-admin"));
  router.post("/", parseJson, controller.createDraft);
  router.get("/:id", controller.detail("site-admin"));
  router.put("/:id", parseJson, controller.saveDraft);
  router.post("/:id/photos", parsePhoto, controller.uploadPhoto);
  router.get("/:id/photos/:photoId/preview", controller.previewPhoto);
  router.delete("/:id/photos/:photoId", controller.removePhoto);
  router.patch("/:id/time-zone", parseJson, controller.configureTimeZone);
  router.patch("/:id/room-types/:roomTypeId", parseJson, controller.updateRoomType);
  router.post("/:id/publish", controller.publish);
  router.post("/:id/archive", controller.archive);
  router.use(handleListingError);
  return router;
}

export function publicListingRoutes(controller: ListingController, reviews: ReturnType<typeof createReviewController>) {
  const router = Router();
  router.get("/", controller.list("guest"));
  router.get("/:id", controller.detail("guest"));
  router.get("/:id/reviews", reviews.list);
  router.post("/:id/reviews", json({ limit: "8kb" }), reviews.create);
  router.use(handleListingError);
  return router;
}
