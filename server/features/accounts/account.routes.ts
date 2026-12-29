import { Router } from "express";
import { accountPaths } from "../../../shared/account-forms.ts";
import type { createAccountController } from "./account.controller.ts";

const rateLimitedPaths = [...Object.values(accountPaths), "/send-verification-email"].map((path) => `/api/auth${path}`);

export function accountRoutes(controller: ReturnType<typeof createAccountController>) {
  const router = Router();
  // Limit the same routes Better Auth receives, before it reads their request bodies.
  router.post(rateLimitedPaths, controller.rateLimit, controller.handleAuth);
  router.post("/api/auth/sign-out", controller.handleAuth);
  router.get(["/api/auth/verify-email", "/api/auth/reset-password/:token"], controller.handleAuth);
  router.get("/api/session", controller.session);
  router.get("/api/admin/access", controller.requireSiteAdmin, (_request, response) => response.status(204).end());
  return router;
}
