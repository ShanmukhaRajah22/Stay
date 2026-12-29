import { v2 as cloudinary } from "cloudinary";
import type { photoTypes } from "../shared/listings.ts";

export type ListingImages = {
  upload: (body: Buffer) => Promise<{ assetId: string; url: string }>;
  remove: (assetId: string) => Promise<void>;
};

export function cloudinaryListingImages(cloudName: string, apiKey: string, apiSecret: string): ListingImages {
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  return {
    upload(body) {
      return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream({
          resource_type: "image", folder: "stay/listings", allowed_formats: ["jpg", "png", "webp"], timeout: 15_000,
        }, (error, result) => {
          if (error || !result?.secure_url || !result.public_id) reject(new Error("Cloudinary photo upload failed."));
          else resolve({ assetId: result.public_id, url: result.secure_url });
        });
        stream.once("error", reject).end(body);
      });
    },
    async remove(assetId) {
      const result = await cloudinary.uploader.destroy(assetId, { resource_type: "image", invalidate: true });
      if (result.result !== "ok" && result.result !== "not found") throw new Error("Cloudinary photo removal failed.");
    },
  };
}

export function isListingImage(body: unknown, mime: typeof photoTypes[number]) {
  if (!Buffer.isBuffer(body)) return false;
  if (mime === "image/png") return body.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"));
  if (mime === "image/jpeg") return body.subarray(0, 3).equals(Buffer.from("ffd8ff", "hex"));
  return body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP";
}
