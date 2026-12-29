import { resolve } from "node:path";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { createApp } from "./app.ts";
import { connectDatabase } from "./db/database.ts";
import { createEmailSender } from "./features/accounts/email.ts";
import { readAppEnvironment } from "./env.ts";
import { cloudinaryListingImages } from "./features/listings/listing-images.ts";

const env = readAppEnvironment();
const { db, pool } = connectDatabase(env.DATABASE_URL);
const redis = env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
  ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
  : undefined;
const limiter = redis && new Ratelimit({
  redis, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "stay:accounts", timeout: 2000,
});

const app = createApp({
  db,
  origin: env.APP_ORIGIN,
  authSecret: env.BETTER_AUTH_SECRET,
  trustProxyHops: env.TRUST_PROXY_HOPS,
  clientDirectory: process.env.NODE_ENV === "production" ? resolve("client/dist") : undefined,
  sendEmail: createEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM),
  listingImages: env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
    ? cloudinaryListingImages(env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET)
    : undefined,
  localAuthLimits: !limiter,
  checkAuthLimit: async (key) => {
    if (!limiter) return { success: true, reset: Date.now() };
    const result = await limiter.limit(key);
    if (result.reason === "timeout") throw new Error("Account rate limiter timed out.");
    return result;
  },
});

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`Stay server listening on ${env.HOST}:${env.PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => server.close(() => { void pool.end(); }));
}
