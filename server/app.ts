import express from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import helmet from "helmet";
import { resolve } from "node:path";
import { accountPaths } from "../shared/account-forms.ts";
import { createAuth } from "./auth.ts";
import type { ErrorRequestHandler, Request, RequestHandler, Response } from "express";
import { adminListings, publicListings } from "./listings.ts";
import type { ListingImages } from "./listing-images.ts";
import { bookingRoutes } from "./bookings.ts";

type AppOptions = Parameters<typeof createAuth>[0] & {
  checkAuthLimit: (key: string) => Promise<{ success: boolean; reset: number }>;
  trustProxyHops?: number;
  clientDirectory?: string;
  listingImages?: ListingImages;
  now?: () => Date;
};

export function createApp(options: AppOptions) {
  const app = express();
  const auth = createAuth(options);
  const handleAuth = toNodeHandler(auth);
  app.disable("x-powered-by");
  app.set("trust proxy", options.trustProxyHops ?? false);
  app.use(helmet({
    strictTransportSecurity: options.origin.startsWith("https:") ? undefined : false,
    contentSecurityPolicy: { directives: { imgSrc: ["'self'", "data:", "https://res.cloudinary.com", "https://api.cloudinary.com", "https://tile.openstreetmap.org"] } },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }));

  const rateLimitedPaths = [...Object.values(accountPaths), "/send-verification-email"].map((path) => `/api/auth${path}`);
  // Register and limit the same account routes before Better Auth reads their bodies.
  app.post(rateLimitedPaths, async (request, response, next) => {
    try {
      const limit = await options.checkAuthLimit(request.ip ?? "unknown");
      if (!limit.success) {
        response.set("Retry-After", String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))));
        response.status(429).json({ message: "Too many attempts. Please try again shortly." });
        return;
      }
      next();
    } catch {
      console.error("The account rate limiter is unavailable.");
      response.status(503).json({ message: "Accounts are temporarily unavailable. Please try again shortly." });
    }
  }, handleAuth);
  app.post("/api/auth/sign-out", handleAuth);
  app.get(["/api/auth/verify-email", "/api/auth/reset-password/:token"], handleAuth);

  async function requireAccount(request: Request, response: Response) {
    response.set("Cache-Control", "no-store");
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) {
      response.status(401).json({ message: "Sign in to continue." });
    }
    return session?.user;
  }

  app.get("/api/session", async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    const { name, email, role } = account;
    response.json({ name, email, role });
  });

  const requireSiteAdmin: RequestHandler = async (request, response, next) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    if (account.role !== "site-admin") {
      response.status(403).json({ message: "Site Admin access is required." });
      return;
    }
    next();
  };

  app.get("/api/admin/access", requireSiteAdmin, (_request, response) => response.status(204).end());
  app.use("/api/admin/listings", requireSiteAdmin, adminListings(options.db, options.origin, options.listingImages));
  app.use("/api/listings", publicListings(options.db));
  app.use("/api/bookings", bookingRoutes(options.db, options.origin, requireAccount, options.now ?? (() => new Date())));

  app.use("/api", (_request, response) => response.status(404).json({ message: "Page not found." }));
  if (options.clientDirectory) {
    const index = resolve(options.clientDirectory, "index.html");
    app.use(express.static(options.clientDirectory));
    app.get("/{*path}", (_request, response) => response.sendFile(index));
  }
  const handleError: ErrorRequestHandler = (_error, _request, response, next) => {
    if (response.headersSent) {
      next();
      return;
    }
    console.error("An unexpected Stay request error occurred.");
    response.status(500).json({ message: "Something went wrong. Please try again shortly." });
  };
  app.use(handleError);
  return app;
}
