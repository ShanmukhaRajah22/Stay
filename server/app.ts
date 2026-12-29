import express from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import helmet from "helmet";
import { resolve } from "node:path";
import { createAuth } from "./auth.ts";
import type { ErrorRequestHandler } from "express";

type AppOptions = Parameters<typeof createAuth>[0] & {
  checkAuthLimit: (key: string) => Promise<{ success: boolean; reset: number }>;
  trustProxyHops?: number;
  clientDirectory?: string;
};

export function createApp(options: AppOptions) {
  const app = express();
  const auth = createAuth(options);
  app.disable("x-powered-by");
  app.set("trust proxy", options.trustProxyHops ?? false);
  app.use(helmet({ strictTransportSecurity: options.origin.startsWith("https:") ? undefined : false }));

  app.post([
    "/api/auth/sign-in/email",
    "/api/auth/sign-up/email",
    "/api/auth/request-password-reset",
    "/api/auth/reset-password",
    "/api/auth/send-verification-email",
  ], async (request, response, next) => {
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
  });

  // Better Auth reads its own request body and must be mounted before JSON middleware.
  app.all("/api/auth/*splat", toNodeHandler(auth));

  app.get("/api/session", async (request, response) => {
    response.set("Cache-Control", "no-store");
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) {
      response.status(401).json({ message: "Sign in to continue." });
      return;
    }
    const { name, email, role } = session.user;
    response.json({ name, email, role });
  });

  app.get("/api/admin/access", async (request, response) => {
    response.set("Cache-Control", "no-store");
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) {
      response.status(401).json({ message: "Sign in to continue." });
      return;
    }
    if (session.user.role !== "site-admin") {
      response.status(403).json({ message: "Site Admin access is required." });
      return;
    }
    response.status(204).end();
  });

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
    console.error("An unexpected account request error occurred.");
    response.status(500).json({ message: "Something went wrong. Please try again shortly." });
  };
  app.use(handleError);
  return app;
}
