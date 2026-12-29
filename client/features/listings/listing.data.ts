import { redirect } from "react-router-dom";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router-dom";
import { z } from "zod";
import { createListingDraft, listingDetail, listingPhotoView, listingSummary } from "../../../shared/listings.ts";
import type { SaveListingDraft } from "../../../shared/listings.ts";
import { hotelTimeZone } from "../../../shared/stay-dates.ts";
import { apiErrorMessage, apiRequest, jsonRequest } from "../../lib/api.ts";

const adminApi = "/api/admin/listings";

function adminListingPath(id: string) {
  return `${adminApi}/${encodeURIComponent(id)}`;
}

export async function loadPublicListings() {
  return z.array(listingSummary).parse(await (await apiRequest("/api/listings")).json());
}

export async function loadPublicListing({ params }: LoaderFunctionArgs) {
  return listingDetail.parse(await (await apiRequest(`/api/listings/${encodeURIComponent(params.id ?? "")}`)).json());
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

export async function configureTimeZone({ params, request }: ActionFunctionArgs) {
  const input = hotelTimeZone.safeParse((await request.formData()).get("timeZone"));
  if (!input.success) return { error: input.error.issues[0].message };
  const id = params.id ?? "";
  try {
    await apiRequest(`${adminListingPath(id)}/time-zone`, jsonRequest("PATCH", { timeZone: input.data }));
    return redirect(`/admin/listings/${encodeURIComponent(id)}`);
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
