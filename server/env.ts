import { z } from "zod";
import { groqSearchModels } from "../shared/ai-search.ts";

const databaseUrl = z.url().refine((value) => /^postgres(ql)?:\/\//.test(value), "Use a PostgreSQL URL.");
const sentryDsn = z.url({ protocol: /^https$/, normalize: true }).refine((value) => {
  const url = URL.parse(value);
  return url !== null && /^\w+$/.test(url.username) && !url.password
    && /^(?:[\w.-]+|\[[0-9a-f:]+\])$/i.test(url.hostname)
    && /\/\d+$/.test(url.pathname) && !url.search && !url.hash;
}, "Use the public HTTPS DSN from your Sentry project settings.");

export function readDatabaseUrl() {
  return z.object({ DATABASE_URL: databaseUrl }).parse(process.env).DATABASE_URL;
}

export function readMigrationDatabaseUrl() {
  return process.env.DATABASE_URL_UNPOOLED ? databaseUrl.parse(process.env.DATABASE_URL_UNPOOLED) : readDatabaseUrl();
}

export function readAppEnvironment(environment: NodeJS.ProcessEnv = process.env) {
  const production = environment.NODE_ENV === "production";
  const env = z.object({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: z.url().refine((value) => {
      const url = new URL(value);
      return url.origin === value && (url.protocol === "https:" || (!production && url.protocol === "http:"));
    }, "Use the browser origin, with no trailing slash. Production requires HTTPS."),
    BETTER_AUTH_SECRET: z.string().min(32),
    NEON_AUTH_BASE_URL: z.url({ protocol: /^https$/ }).optional(),
    NEON_AUTH_COOKIE_SECRET: z.string().min(32).optional(),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    HOST: z.string().default("127.0.0.1"),
    TRUST_PROXY_HOPS: z.coerce.number().int().nonnegative().default(0),
    RESEND_API_KEY: z.string().min(1).optional(),
    EMAIL_FROM: z.string().min(1).optional(),
    SENTRY_DSN: sentryDsn.optional(),
    UPSTASH_REDIS_REST_URL: z.url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    GROQ_API_KEY: z.string().trim().min(1).optional(),
    GROQ_MODEL: z.enum(groqSearchModels).default(groqSearchModels[0]),
    CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
    CLOUDINARY_API_KEY: z.string().min(1).optional(),
    CLOUDINARY_API_SECRET: z.string().min(1).optional(),
  }).parse(environment);

  if (env.NEON_AUTH_BASE_URL && !env.NEON_AUTH_COOKIE_SECRET) {
    throw new Error("Set NEON_AUTH_COOKIE_SECRET when using Neon Auth.");
  }

  if ((production || env.RESEND_API_KEY || env.EMAIL_FROM) && (!env.RESEND_API_KEY || !env.EMAIL_FROM)) {
    throw new Error("Set both RESEND_API_KEY and EMAIL_FROM to send real email.");
  }
  if ((production || env.UPSTASH_REDIS_REST_URL || env.UPSTASH_REDIS_REST_TOKEN)
    && (!env.UPSTASH_REDIS_REST_URL || !env.UPSTASH_REDIS_REST_TOKEN)) {
    throw new Error("Set both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN to enable distributed limits.");
  }
  const cloudinary = [env.CLOUDINARY_CLOUD_NAME, env.CLOUDINARY_API_KEY, env.CLOUDINARY_API_SECRET];
  if (cloudinary.some(Boolean) && !cloudinary.every(Boolean)) {
    throw new Error("Set all three Cloudinary variables to enable listing photos.");
  }
  return env;
}
