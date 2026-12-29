import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { Router, json, raw } from "express";
import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import {
  createListingDraft, maxPhotoBytes, maxRoomTypes, minRoomCapacity, minRoomTypes, photoTypes, photosPerListing, saveListingDraft,
} from "../shared/listings.ts";
import type { ListingDetail } from "../shared/listings.ts";
import { hotelTimeZone } from "../shared/stay-dates.ts";
import type { Database } from "./database.ts";
import { isListingImage } from "./listing-images.ts";
import type { ListingImages } from "./listing-images.ts";
import { hotelListing, listingPhoto, roomType } from "./listing-schema.ts";

const listingId = z.uuid();
const photoMime = z.enum(photoTypes);
const parseJson = json({ limit: "32kb" });
const parsePhoto = raw({ type: [...photoTypes], limit: maxPhotoBytes, inflate: false });
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type ListingAudience = "guest" | "site-admin";

class ListingError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function validId(id: string) {
  if (!listingId.safeParse(id).success) throw new ListingError(404, "Hotel Listing or photo not found.");
  return id;
}

function readInput<Output>(schema: z.ZodType<Output>, body: unknown): Output {
  const result = schema.safeParse(body);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    throw new ListingError(400, `${field}${issue.message}`);
  }
  return result.data;
}

function publicationFilter(audience: ListingAudience) {
  return audience === "guest" ? eq(hotelListing.status, "published") : undefined;
}

function draftPhotoUrl(listing: string, photo: string) {
  return `/api/admin/listings/${listing}/photos/${photo}/preview`;
}

function summaries(db: Database, audience: ListingAudience) {
  const cover = db.select({ url: listingPhoto.url }).from(listingPhoto)
    .where(eq(listingPhoto.listingId, hotelListing.id)).orderBy(asc(listingPhoto.position)).limit(1);
  return db.select({
    id: hotelListing.id, name: hotelListing.name, status: hotelListing.status,
    city: hotelListing.city, address: hotelListing.address, coverUrl: audience === "guest" ? sql<string | null>`(${cover})` : sql<null>`null`,
  }).from(hotelListing).where(publicationFilter(audience))
    .orderBy(asc(hotelListing.name), asc(hotelListing.id));
}

async function detail(db: Database, id: string, audience: ListingAudience): Promise<ListingDetail> {
  const [listing] = await db.select().from(hotelListing).where(and(
    eq(hotelListing.id, id), publicationFilter(audience),
  ));
  if (!listing) throw new ListingError(404, "Hotel Listing not found.");
  const [photos, rooms] = await Promise.all([
    db.select({ id: listingPhoto.id, url: listingPhoto.url }).from(listingPhoto)
      .where(eq(listingPhoto.listingId, id)).orderBy(asc(listingPhoto.position)),
    db.select({
      id: roomType.id, name: roomType.name, capacity: roomType.capacity, maxPartySize: roomType.maxPartySize,
      nightlyRatePaise: roomType.nightlyRatePaise, beachView: roomType.beachView,
    }).from(roomType).where(eq(roomType.listingId, id)).orderBy(asc(roomType.position)),
  ]);
  const { latitude, longitude, ...fields } = listing;
  return {
    ...fields, roomTypes: rooms,
    photos: photos.map((photo) => listing.status === "draft" ? { id: photo.id, url: draftPhotoUrl(id, photo.id) } : photo),
    pin: latitude === null || longitude === null ? null : { latitude, longitude },
  };
}

function assertDraft(listing: typeof hotelListing.$inferSelect | undefined) {
  if (!listing) throw new ListingError(404, "Hotel Listing not found.");
  if (listing.status !== "draft") throw new ListingError(409, "This Hotel Listing is already published.");
  return listing;
}

// A listing lock keeps edits, photo changes, and publication from racing each other.
function withDraft<Result>(db: Database, id: string, change: (tx: Transaction, draft: typeof hotelListing.$inferSelect) => Promise<Result>) {
  return db.transaction(async (tx) => {
    const [listing] = await tx.select().from(hotelListing).where(eq(hotelListing.id, id)).for("update");
    return change(tx, assertDraft(listing));
  });
}

async function removeCloudPhoto(images: ListingImages, assetId: string) {
  try {
    await images.remove(assetId);
  } catch {
    console.error("Hotel Listing photo cleanup failed.");
  }
}

function requireImageStorage(images?: ListingImages) {
  if (!images) throw new ListingError(503, "Photo uploads are unavailable. Configure Cloudinary to manage photos.");
  return images;
}

const handleListingError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (error instanceof ListingError) {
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

export function adminListings(db: Database, origin: string, images?: ListingImages) {
  const router = Router();
  router.use((request, response, next) => {
    if (request.method !== "GET" && request.method !== "HEAD" && request.get("Origin") !== origin) {
      response.status(403).json({ message: "This request must come from Stay." });
      return;
    }
    next();
  });

  router.get("/", async (_request, response) => response.json(await summaries(db, "site-admin")));
  router.post("/", parseJson, async (request, response) => {
    const input = readInput(createListingDraft, request.body);
    const [draft] = await db.insert(hotelListing).values(input).returning();
    response.status(201).json({ id: draft.id });
  });
  router.get("/:id", async (request, response) => response.json(await detail(db, validId(request.params.id), "site-admin")));

  router.put("/:id", parseJson, async (request, response) => {
    const id = validId(request.params.id);
    const { pin, roomTypes, ...fields } = readInput(saveListingDraft, request.body);
    await withDraft(db, id, async (tx) => {
      await tx.update(hotelListing).set({ ...fields, latitude: pin?.latitude ?? null, longitude: pin?.longitude ?? null })
        .where(eq(hotelListing.id, id));
      // Draft Room Types have no Bookings, so replace them together in this transaction.
      await tx.delete(roomType).where(eq(roomType.listingId, id));
      if (roomTypes.length > 0) {
        await tx.insert(roomType).values(roomTypes.map((room, position) => ({ ...room, position, listingId: id })));
      }
    });
    response.status(204).end();
  });

  router.post("/:id/photos", parsePhoto, async (request, response) => {
    const id = validId(request.params.id);
    const mime = photoMime.safeParse(request.get("Content-Type")?.split(";", 1)[0]);
    const body: unknown = request.body;
    if (!mime.success || !Buffer.isBuffer(body) || !isListingImage(body, mime.data)) {
      throw new ListingError(415, "Choose a JPEG, PNG, or WebP photo.");
    }
    const storage = requireImageStorage(images);
    const [listing] = await db.select().from(hotelListing).where(eq(hotelListing.id, id));
    assertDraft(listing);
    const existing = await db.select({ id: listingPhoto.id }).from(listingPhoto).where(eq(listingPhoto.listingId, id));
    if (existing.length >= photosPerListing) throw new ListingError(409, "Remove a photo before uploading another.");

    // Keep the external upload outside the transaction. Recheck the draft and available slot under the lock.
    const upload = await storage.upload(body).catch(() => {
      console.error("Hotel Listing photo upload failed.");
      throw new ListingError(502, "The photo service could not save that image. Try again.");
    });
    const photo = await withDraft(db, id, async (tx) => {
      const photos = await tx.select({ position: listingPhoto.position }).from(listingPhoto).where(eq(listingPhoto.listingId, id));
      if (photos.length >= photosPerListing) throw new ListingError(409, "Remove a photo before uploading another.");
      const position = Math.max(-1, ...photos.map((item) => item.position)) + 1;
      const [saved] = await tx.insert(listingPhoto).values({ listingId: id, position, ...upload })
        .returning({ id: listingPhoto.id });
      return saved;
    }).catch(async (error: unknown) => {
      // If the commit outcome is uncertain, never remove an image the database may reference.
      const referenced = await db.select({ id: listingPhoto.id }).from(listingPhoto)
        .where(eq(listingPhoto.assetId, upload.assetId)).then((rows) => rows.length > 0, () => true);
      if (!referenced) await removeCloudPhoto(storage, upload.assetId);
      throw error;
    });
    response.status(201).json({ id: photo.id, url: draftPhotoUrl(id, photo.id) });
  });

  router.get("/:id/photos/:photoId/preview", async (request, response) => {
    const id = validId(request.params.id);
    const photoId = validId(request.params.photoId);
    const [photo] = await db.select({ assetId: listingPhoto.assetId, url: listingPhoto.url }).from(listingPhoto)
      .where(and(eq(listingPhoto.listingId, id), eq(listingPhoto.id, photoId)));
    if (!photo) throw new ListingError(404, "Photo not found.");
    response.redirect(302, requireImageStorage(images).preview(photo));
  });

  router.delete("/:id/photos/:photoId", async (request, response) => {
    const id = validId(request.params.id);
    const photoId = validId(request.params.photoId);
    const storage = requireImageStorage(images);
    const photo = await withDraft(db, id, async (tx) => {
      const [removed] = await tx.delete(listingPhoto).where(and(eq(listingPhoto.listingId, id), eq(listingPhoto.id, photoId)))
        .returning({ assetId: listingPhoto.assetId });
      if (!removed) throw new ListingError(404, "Photo not found.");
      return removed;
    });
    await removeCloudPhoto(storage, photo.assetId);
    response.status(204).end();
  });

  router.patch("/:id/time-zone", parseJson, async (request, response) => {
    const id = validId(request.params.id);
    const { timeZone } = readInput(z.strictObject({ timeZone: hotelTimeZone }), request.body);
    const [saved] = await db.update(hotelListing).set({ timeZone }).where(and(eq(hotelListing.id, id),
      eq(hotelListing.status, "published"), isNull(hotelListing.timeZone))).returning({ id: hotelListing.id });
    if (!saved) throw new ListingError(409, "This Hotel Listing does not need a time zone set here.");
    response.status(204).end();
  });

  router.post("/:id/publish", async (request, response) => {
    const id = validId(request.params.id);
    await withDraft(db, id, async (tx, draft) => {
      if (!draft.address || draft.latitude === null || draft.longitude === null) {
        throw new ListingError(422, "Enter the address and set a map pin before publishing.");
      }
      if (!draft.timeZone) throw new ListingError(422, "Set the hotel time zone before publishing.");
      const photos = await tx.select({ id: listingPhoto.id }).from(listingPhoto).where(eq(listingPhoto.listingId, id));
      if (photos.length !== photosPerListing) throw new ListingError(422, "Add exactly three photos before publishing.");
      const rooms = await tx.select({ capacity: roomType.capacity }).from(roomType).where(eq(roomType.listingId, id));
      if (rooms.length < minRoomTypes || rooms.length > maxRoomTypes) {
        throw new ListingError(422, "Add two to four Room Types before publishing.");
      }
      if (rooms.some((room) => room.capacity < minRoomCapacity)) {
        throw new ListingError(422, "Each Room Type needs at least 10 rooms before publishing.");
      }
      await tx.update(hotelListing).set({ status: "published" }).where(eq(hotelListing.id, id));
    });
    response.json({ id, status: "published" });
  });
  router.use(handleListingError);
  return router;
}

export function publicListings(db: Database) {
  const router = Router();
  router.get("/", async (_request, response) => response.json(await summaries(db, "guest")));
  router.get("/:id", async (request, response) => response.json(await detail(db, validId(request.params.id), "guest")));
  router.use(handleListingError);
  return router;
}
