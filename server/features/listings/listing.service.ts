import { maxRoomTypes, minRoomCapacity, minRoomTypes, photosPerListing } from "../../../shared/listings.ts";
import type { PublishedRoomTypeUpdate, SaveListingDraft } from "../../../shared/listings.ts";
import type { Database, DatabaseTransaction } from "../../db/database.ts";
import { lockListingRoomTypes, lockRoomType } from "../../db/room-inventory.ts";
import { HttpError } from "../../http/http-error.ts";
import { findConfirmedRoomBookings } from "../bookings/booking.repository.ts";
import { peakRoomOccupancy } from "../bookings/room-occupancy.ts";
import type { ListingImages } from "./listing-images.ts";
import {
  deletePhoto, findListing, findPhoto, insertDraft, insertPhoto, listPhotos, listRoomTypes, listSummaries,
  lockListing, markArchived, markPublished, referencesAsset, setMissingTimeZone, updateDraft, updateRoomType,
} from "./listing.repository.ts";
import type { ListingAudience, ListingRow } from "./listing.repository.ts";

function assertDraft(listing: ListingRow | undefined) {
  if (!listing) throw new HttpError(404, "Hotel Listing not found.");
  if (listing.status === "archived") throw new HttpError(409, "This Hotel Listing is archived.");
  if (listing.status !== "draft") throw new HttpError(409, "This Hotel Listing is already published.");
  return listing;
}

async function removeCloudPhoto(images: ListingImages, assetId: string) {
  try {
    await images.remove(assetId);
  } catch {
    console.error("Hotel Listing photo cleanup failed.");
  }
}

export function createListingService(db: Database, images?: ListingImages) {
  // The lock keeps draft edits, photo changes, and publication from racing each other.
  function withDraft<Result>(id: string, change: (tx: DatabaseTransaction, draft: ListingRow) => Promise<Result>) {
    return db.transaction(async (tx) => change(tx, assertDraft(await lockListing(tx, id))));
  }

  function requireImageStorage() {
    if (!images) throw new HttpError(503, "Photo uploads are unavailable. Configure Cloudinary to manage photos.");
    return images;
  }

  return {
    list(audience: ListingAudience) {
      return listSummaries(db, audience);
    },

    async detail(id: string, audience: ListingAudience) {
      const listing = await findListing(db, id, audience);
      if (!listing) throw new HttpError(404, "Hotel Listing not found.");
      const [photos, roomTypes] = await Promise.all([listPhotos(db, id), listRoomTypes(db, id)]);
      return { listing, photos, roomTypes };
    },

    createDraft(name: string) {
      return insertDraft(db, name);
    },

    saveDraft(id: string, input: SaveListingDraft) {
      return withDraft(id, (tx) => updateDraft(tx, id, input));
    },

    async uploadPhoto(id: string, body: Buffer) {
      const storage = requireImageStorage();
      assertDraft(await findListing(db, id, "site-admin"));
      const existing = await listPhotos(db, id);
      if (existing.length >= photosPerListing) throw new HttpError(409, "Remove a photo before uploading another.");

      // Upload outside the transaction. Recheck the draft and available slot under the lock.
      const upload = await storage.upload(body).catch(() => {
        console.error("Hotel Listing photo upload failed.");
        throw new HttpError(502, "The photo service could not save that image. Try again.");
      });
      return withDraft(id, async (tx) => {
        const photos = await listPhotos(tx, id);
        if (photos.length >= photosPerListing) throw new HttpError(409, "Remove a photo before uploading another.");
        const position = Math.max(-1, ...photos.map((item) => item.position)) + 1;
        return insertPhoto(tx, { listingId: id, position, ...upload });
      }).catch(async (error: unknown) => {
        // An uncertain commit must not cause removal of an image the database may reference.
        const referenced = await referencesAsset(db, upload.assetId).catch(() => true);
        if (!referenced) await removeCloudPhoto(storage, upload.assetId);
        throw error;
      });
    },

    async previewPhoto(id: string, photoId: string) {
      const photo = await findPhoto(db, id, photoId);
      if (!photo) throw new HttpError(404, "Photo not found.");
      return requireImageStorage().preview(photo);
    },

    async removePhoto(id: string, photoId: string) {
      const storage = requireImageStorage();
      const photo = await withDraft(id, async (tx) => {
        const removed = await deletePhoto(tx, id, photoId);
        if (!removed) throw new HttpError(404, "Photo not found.");
        return removed;
      });
      await removeCloudPhoto(storage, photo.assetId);
    },

    async configureTimeZone(id: string, timeZone: string) {
      const saved = await setMissingTimeZone(db, id, timeZone);
      if (!saved) throw new HttpError(409, "This Hotel Listing does not need a time zone set here.");
    },

    updatePublishedRoomType(listingId: string, roomTypeId: string, input: PublishedRoomTypeUpdate) {
      return db.transaction(async (tx) => {
        const roomType = await lockRoomType(tx, roomTypeId);
        if (!roomType || roomType.listingId !== listingId.toLowerCase()) throw new HttpError(404, "Room Type not found on this Hotel Listing.");

        const listing = await findListing(tx, listingId, "site-admin");
        if (listing?.status !== "published") throw new HttpError(409, "Only published Hotel Listings can use this Room Type editor.");
        if (input.capacity !== undefined && input.capacity < roomType.capacity) {
          const bookings = await findConfirmedRoomBookings(tx, roomTypeId);
          if (peakRoomOccupancy(bookings) > input.capacity) {
            throw new HttpError(409, "That capacity is too low for at least one night with confirmed Bookings.");
          }
        }
        await updateRoomType(tx, roomTypeId, input);
      }, { isolationLevel: "read committed" });
    },

    archive(id: string) {
      return db.transaction(async (tx) => {
        const listing = await lockListing(tx, id);
        if (!listing) throw new HttpError(404, "Hotel Listing not found.");
        if (listing.status === "archived") return;
        if (listing.status !== "published") throw new HttpError(409, "Publish this Hotel Listing before archiving it.");

        // A checkout waiting for one of these locks will see the archived status before it can book.
        await lockListingRoomTypes(tx, id);
        await markArchived(tx, id);
      }, { isolationLevel: "read committed" });
    },

    publish(id: string) {
      return withDraft(id, async (tx, draft) => {
        if (!draft.address || draft.latitude === null || draft.longitude === null) {
          throw new HttpError(422, "Enter the address and set a map pin before publishing.");
        }
        if (!draft.timeZone) throw new HttpError(422, "Set the hotel time zone before publishing.");
        const photos = await listPhotos(tx, id);
        if (photos.length !== photosPerListing) throw new HttpError(422, "Add exactly three photos before publishing.");
        const rooms = await listRoomTypes(tx, id);
        if (rooms.length < minRoomTypes || rooms.length > maxRoomTypes) {
          throw new HttpError(422, "Add two to four Room Types before publishing.");
        }
        if (rooms.some((room) => room.capacity < minRoomCapacity)) {
          throw new HttpError(422, "Each Room Type needs at least 10 rooms before publishing.");
        }
        await markPublished(tx, id);
      });
    },
  };
}
