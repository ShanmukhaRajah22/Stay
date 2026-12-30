import type { Express } from "express";
import { accountPaths } from "../../../shared/account-forms.ts";
import type { createAccountController } from "./account.controller.ts";

const rateLimitedPaths = [...Object.values(accountPaths), "/send-verification-email"].map((path) => `/api/auth${path}`);

export function registerAccountRoutes(app: Express, controller: ReturnType<typeof createAccountController>) {
  // Limit the same routes Better Auth receives, before it reads their request bodies.
  for (const path of rateLimitedPaths) app.post(path, controller.rateLimit, controller.handleAuth);
  app.post("/api/auth/sign-out", controller.handleAuth);
  app.get("/api/auth/verify-email", controller.handleAuth);
  app.get("/api/auth/reset-password/:token", controller.handleAuth);
  app.get("/api/session", controller.session);
  app.get("/api/admin/access", controller.requireSiteAdmin, (_request, response) => response.status(204).end());
}
