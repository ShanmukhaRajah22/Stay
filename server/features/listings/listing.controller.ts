import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";
import { createListingDraft, photoTypes, saveListingDraft, updatePublishedRoomType } from "../../../shared/listings.ts";
import type { ListingDetail } from "../../../shared/listings.ts";
import { hotelTimeZone } from "../../../shared/stay-dates.ts";
import { HttpError } from "../../http/http-error.ts";
import { uuidParam } from "../../http/request.ts";
import { isListingImage } from "./listing-images.ts";
import type { ListingAudience } from "./listing.repository.ts";
import type { createListingService } from "./listing.service.ts";

const photoMime = z.enum(photoTypes);
const timeZoneInput = z.strictObject({ timeZone: hotelTimeZone });

function listingId(value: unknown) {
  return uuidParam(value, "Hotel Listing or photo not found.");
}

function readInput<Output>(schema: z.ZodType<Output>, body: unknown): Output {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    throw new HttpError(400, `${field}${issue.message}`);
  }
  return result.data;
}

function draftPhotoUrl(listing: string, photo: string) {
  return `/api/admin/listings/${listing}/photos/${photo}/preview`;
}

export function createListingController(service: ReturnType<typeof createListingService>) {
  const list = (audience: ListingAudience): RequestHandler => async (_request, response) => {
    response.json(await service.list(audience));
  };

  const detail = (audience: ListingAudience): RequestHandler => async (request, response) => {
    const id = listingId(request.params.id);
    const { listing, photos, roomTypes } = await service.detail(id, audience);
    const { latitude, longitude, ...fields } = listing;
    const result: ListingDetail = {
      ...fields,
      roomTypes,
      photos: photos.map((photo) => ({
        id: photo.id,
        url: fields.status === "draft" ? draftPhotoUrl(id, photo.id) : photo.url,
      })),
      pin: latitude === null || longitude === null ? null : { latitude, longitude },
    };
    response.json(result);
  };

  const createDraft: RequestHandler = async (request, response) => {
    const { name } = readInput(createListingDraft, request.body);
    response.status(201).json(await service.createDraft(name));
  };

  const saveDraft: RequestHandler = async (request, response) => {
    await service.saveDraft(listingId(request.params.id), readInput(saveListingDraft, request.body));
    response.status(204).end();
  };

  const uploadPhoto: RequestHandler = async (request, response) => {
    const id = listingId(request.params.id);
    const mime = photoMime.safeParse(request.get("Content-Type")?.split(";", 1)[0]);
    const body: unknown = request.body;
    if (!mime.success || !Buffer.isBuffer(body) || !isListingImage(body, mime.data)) {
      throw new HttpError(415, "Choose a JPEG, PNG, or WebP photo.");
    }
    const photo = await service.uploadPhoto(id, body);
    response.status(201).json({ id: photo.id, url: draftPhotoUrl(id, photo.id) });
  };

  const previewPhoto: RequestHandler = async (request, response) => {
    const url = await service.previewPhoto(listingId(request.params.id), listingId(request.params.photoId));
    response.redirect(302, url);
  };

  const removePhoto: RequestHandler = async (request, response) => {
    await service.removePhoto(listingId(request.params.id), listingId(request.params.photoId));
    response.status(204).end();
  };

  const configureTimeZone: RequestHandler = async (request, response) => {
    const id = listingId(request.params.id);
    const { timeZone } = readInput(timeZoneInput, request.body);
    await service.configureTimeZone(id, timeZone);
    response.status(204).end();
  };

  const publish: RequestHandler = async (request, response) => {
    const id = listingId(request.params.id);
    await service.publish(id);
    response.json({ id, status: "published" });
  };

  const updateRoomType: RequestHandler = async (request, response) => {
    const id = listingId(request.params.id);
    const roomTypeId = uuidParam(request.params.roomTypeId, "Room Type not found on this Hotel Listing.");
    await service.updatePublishedRoomType(id, roomTypeId, readInput(updatePublishedRoomType, request.body));
    response.status(204).end();
  };

  const archive: RequestHandler = async (request, response) => {
    await service.archive(listingId(request.params.id));
    response.status(204).end();
  };

  return { list, detail, createDraft, saveDraft, uploadPhoto, previewPhoto, removePhoto, configureTimeZone, publish, updateRoomType, archive };
}

export const handleListingError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ message: error.message });
    return;
  }
  if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "entity.too.large") {
      response.status(413).json({ message: "The upload or request is too large." });
      return;
    }
    if (error.type === "entity.parse.failed") {
      response.status(400).json({ message: "The request is not valid JSON." });
      return;
    }
    if (error.type === "encoding.unsupported") {
      response.status(415).json({ message: "Upload an uncompressed request body." });
      return;
    }
  }
  next(error);
};
