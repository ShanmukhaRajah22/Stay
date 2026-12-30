import { resolve } from "node:path";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { createApp } from "./app.ts";
import { connectDatabase } from "./db/database.ts";
import { accountEmailMessage } from "./features/accounts/email.ts";
import { readAppEnvironment } from "./env.ts";
import { cloudinaryListingImages } from "./features/listings/listing-images.ts";
import { writeStructuredLog } from "./http/request-diagnostics.ts";
import { createEmailSender } from "./integrations/email.ts";
import { createGroqSearch } from "./integrations/groq-search.ts";
import { createSentryReporter } from "./integrations/sentry.ts";

const env = readAppEnvironment();
const production = process.env.NODE_ENV === "production";
const { db, pool } = connectDatabase(env.DATABASE_URL);
const sendEmail = createEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM);
const sentry = env.SENTRY_DSN ? createSentryReporter(env.SENTRY_DSN, production ? "production" : "development") : undefined;
const redis = env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
  ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
  : undefined;
const limiter = redis && new Ratelimit({
  redis, limiter: Ratelimit.slidingWindow(10, "1 m"), prefix: "stay:accounts", timeout: 2000,
});
const aiLimiter = redis && new Ratelimit({
  redis, limiter: Ratelimit.slidingWindow(5, "1 m"), prefix: "stay:ai-search", timeout: 2000,
});

const app = createApp({
  db,
  origin: env.APP_ORIGIN,
  authSecret: env.BETTER_AUTH_SECRET,
  neonAuth: env.NEON_AUTH_BASE_URL && env.NEON_AUTH_COOKIE_SECRET ? { baseUrl: env.NEON_AUTH_BASE_URL, cookieSecret: env.NEON_AUTH_COOKIE_SECRET } : undefined,
  trustProxyHops: env.TRUST_PROXY_HOPS,
  clientDirectory: production || process.argv.includes("--serve-client") ? resolve("client/dist") : undefined,
  sendEmail: (email) => sendEmail(accountEmailMessage(email)),
  sendBookingEmail: sendEmail,
  diagnostics: { writeLog: writeStructuredLog, reportError: sentry?.reportError },
  listingImages: env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
    ? cloudinaryListingImages(env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET)
    : undefined,
  localAuthLimits: !limiter,
  aiSearch: env.GROQ_API_KEY && aiLimiter ? {
    analyze: createGroqSearch(env.GROQ_API_KEY, env.GROQ_MODEL),
    async checkLimit(key) {
      const result = await aiLimiter.limit(key);
      if (result.reason === "timeout") throw new Error("AI rate limiter timed out.");
      return result;
    },
  } : undefined,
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
  process.once(signal, () => server.close(() => {
    void pool.end();
    void sentry?.close();
  }));
}
