import express from "express";
import helmet from "helmet";
import { resolve } from "node:path";
import { createAuth } from "./features/accounts/auth.ts";
import { createAccountController } from "./features/accounts/account.controller.ts";
import type { CheckAuthLimit } from "./features/accounts/account.controller.ts";
import { registerAccountRoutes } from "./features/accounts/account.routes.ts";
import { createNeonAccountAuth } from "./features/accounts/neon-auth.ts";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { adminListingRoutes, publicListingRoutes } from "./features/listings/listing.routes.ts";
import { createListingController } from "./features/listings/listing.controller.ts";
import { createListingService } from "./features/listings/listing.service.ts";
import type { ListingImages } from "./features/listings/listing-images.ts";
import { createReviewController } from "./features/listings/review.controller.ts";
import { createReviewService } from "./features/listings/review.service.ts";
import { bookingRoutes } from "./features/bookings/booking.routes.ts";
import { createBookingController } from "./features/bookings/booking.controller.ts";
import { createBookingService } from "./features/bookings/booking.service.ts";
import { createSearchController } from "./features/search/search.controller.ts";
import { createAiSearchController } from "./features/search/ai-search.controller.ts";
import type { AiSearchOptions } from "./features/search/ai-search.service.ts";
import { searchRoutes } from "./features/search/search.routes.ts";
import { createSearchService } from "./features/search/search.service.ts";
import { createRequestDiagnostics, requestErrorReason } from "./http/request-diagnostics.ts";
import type { DiagnosticSinks } from "./http/request-diagnostics.ts";
import type { SendEmail } from "./integrations/email.ts";

type AppOptions = Parameters<typeof createAuth>[0] & {
  neonAuth?: { baseUrl: string; cookieSecret: string };
  checkAuthLimit: CheckAuthLimit;
  trustProxyHops?: number;
  clientDirectory?: string;
  listingImages?: ListingImages;
  sendBookingEmail?: SendEmail;
  diagnostics?: DiagnosticSinks;
  aiSearch?: AiSearchOptions;
  now?: () => Date;
};

export function createApp(options: AppOptions) {
  const app = express();
  const diagnostics = createRequestDiagnostics(options.diagnostics);
  function mountApi(path: string, ...handlers: RequestHandler[]) {
    app.use(path, diagnostics.markMount(path), ...handlers);
  }
  app.disable("x-powered-by");
  app.set("trust proxy", options.trustProxyHops ?? false);
  app.use(diagnostics.observe);
  app.use(helmet({
    strictTransportSecurity: options.origin.startsWith("https:") ? undefined : false,
    contentSecurityPolicy: { directives: { imgSrc: ["'self'", "data:", "https://res.cloudinary.com", "https://api.cloudinary.com", "https://tile.openstreetmap.org"] } },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  }));

  const auth = options.neonAuth ? createNeonAccountAuth(options.db, options.origin, options.neonAuth) : createAuth(options);
  const accounts = createAccountController(auth, options.checkAuthLimit);
  registerAccountRoutes(app, accounts);

  const listings = createListingController(createListingService(options.db, options.listingImages));
  const now = options.now ?? (() => new Date());
  const reviews = createReviewController(createReviewService(options.db, now), options.origin, accounts);
  mountApi("/api/admin/listings", accounts.requireSiteAdmin, adminListingRoutes(listings, options.origin));
  mountApi("/api/listings", publicListingRoutes(listings, reviews));
  const bookingService = createBookingService(options.db, now);
  mountApi("/api/bookings", bookingRoutes(createBookingController(bookingService, {
    origin: options.origin, requireAccount: accounts.requireAccount,
    sendEmail: options.sendBookingEmail, recordFailure: diagnostics.recordFailure,
  })));
  const search = createSearchService(options.db, now);
  mountApi("/api/search", searchRoutes(createSearchController(search), createAiSearchController(search, options.origin, now, options.aiSearch)));

  mountApi("/api", (_request, response) => response.status(404).json({ message: "Page not found." }));
  if (options.clientDirectory) {
    const index = resolve(options.clientDirectory, "index.html");
    app.use(express.static(options.clientDirectory));
    app.get("/{*path}", (_request, response) => response.sendFile(index));
  }
  const handleError: ErrorRequestHandler = (error: unknown, request, response, _next) => {
    if (!response.headersSent && error instanceof URIError && "status" in error && error.status === 400) {
      response.status(400).json({ message: "The request URL is not valid." });
      return;
    }
    diagnostics.recordFailure(request, response, { event: "request.failed", status: 500, reason: requestErrorReason(error) });
    if (response.headersSent) {
      response.destroy();
      return;
    }
    response.status(500).json({ message: "Something went wrong. Please try again shortly." });
  };
  app.use(handleError);
  return app;
}
