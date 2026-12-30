import { redirect } from "react-router-dom";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router-dom";
import { z } from "zod";
import { createListingDraft, listingDetail, listingPhotoView, listingSummary, updatePublishedRoomType } from "../../../shared/listings.ts";
import type { SaveListingDraft } from "../../../shared/listings.ts";
import { createReview, listingReviews } from "../../../shared/reviews.ts";
import { hotelTimeZone } from "../../../shared/stay-dates.ts";
import { apiErrorMessage, apiRequest, jsonRequest } from "../../lib/api.ts";
import { rupeesToPaise } from "../../lib/stay-format.ts";

const adminApi = "/api/admin/listings";

function adminListingPath(id: string) {
  return `${adminApi}/${encodeURIComponent(id)}`;
}

function publicListingPath(id: string | undefined) {
  return `/api/listings/${encodeURIComponent(id ?? "")}`;
}

export async function loadPublicListing({ params, request }: LoaderFunctionArgs) {
  const path = publicListingPath(params.id);
  const options = { signal: request.signal };
  const [hotel, reviews] = await Promise.all([
    apiRequest(path, options).then(async (response) => listingDetail.parse(await response.json())),
    apiRequest(`${path}/reviews`, options).then(async (response) => listingReviews.parse(await response.json())).catch(() => null),
  ]);
  return { hotel, reviews };
}

export async function submitListingReview({ params, request }: ActionFunctionArgs) {
  const form = await request.formData();
  const input = createReview.safeParse({ rating: Number(form.get("rating")), comment: form.get("comment") });
  if (!input.success) return { error: input.error.issues[0].message };
  try {
    await apiRequest(`${publicListingPath(params.id)}/reviews`, jsonRequest("POST", input.data));
    return { saved: true };
  } catch (error) {
    return { error: await apiErrorMessage(error) };
  }
}

export async function loadAdminListings() {
  return z.array(listingSummary).parse(await (await apiRequest(adminApi)).json());
}

export async function loadAdminListing({ params }: LoaderFunctionArgs) {
  return listingDetail.parse(await (await apiRequest(adminListingPath(params.id ?? ""))).json());
}

export async function createDraft({ request }: ActionFunctionArgs) {
  const input = createListingDraft.safeParse(Object.fromEntries(await request.formData()));
  if (!input.success) return { error: input.error.issues[0].message };
  try {
    const response = await apiRequest(adminApi, jsonRequest("POST", input.data));
    const draft = z.object({ id: z.uuid() }).parse(await response.json());
    return redirect(`/admin/listings/${draft.id}`);
  } catch (error) {
    return { error: await apiErrorMessage(error) };
  }
}

export async function manageListing({ params, request }: ActionFunctionArgs) {
  const id = params.id ?? "";
  const path = adminListingPath(id);
  const form = await request.formData();
  try {
    switch (form.get("intent")) {
      case "time-zone": {
        const timeZone = hotelTimeZone.safeParse(form.get("timeZone"));
        if (!timeZone.success) return { error: timeZone.error.issues[0].message };
        await apiRequest(`${path}/time-zone`, jsonRequest("PATCH", { timeZone: timeZone.data }));
        return redirect(`/admin/listings/${encodeURIComponent(id)}`);
      }
      case "room-type": {
        const roomTypeId = z.uuid().safeParse(form.get("roomTypeId"));
        if (!roomTypeId.success) return { error: "Room Type not found." };
        const capacity = form.get("capacity");
        const rate = form.get("nightlyRate");
        const update = updatePublishedRoomType.safeParse({
          capacity: capacity === null ? undefined : Number(capacity),
          nightlyRatePaise: rate === null ? undefined : rupeesToPaise(Number(rate)),
        });
        if (!update.success) return { error: update.error.issues[0].message };
        await apiRequest(`${path}/room-types/${roomTypeId.data}`, jsonRequest("PATCH", update.data));
        return { saved: true };
      }
      case "archive":
        await apiRequest(`${path}/archive`, { method: "POST" });
        return { saved: true };
      default:
        return { error: "Choose an action for this Hotel Listing." };
    }
  } catch (error) {
    return { error: await apiErrorMessage(error) };
  }
}

export async function saveDraftDetails(id: string, draft: SaveListingDraft) {
  await apiRequest(adminListingPath(id), jsonRequest("PUT", draft));
}

export async function publishDraft(id: string) {
  await apiRequest(`${adminListingPath(id)}/publish`, { method: "POST" });
}

export async function uploadDraftPhoto(id: string, file: File) {
  const response = await apiRequest(`${adminListingPath(id)}/photos`, {
    method: "POST", headers: { "Content-Type": file.type }, body: file,
  });
  return listingPhotoView.parse(await response.json());
}

export async function removeDraftPhoto(id: string, photoId: string) {
  await apiRequest(`${adminListingPath(id)}/photos/${encodeURIComponent(photoId)}`, { method: "DELETE" });
}
