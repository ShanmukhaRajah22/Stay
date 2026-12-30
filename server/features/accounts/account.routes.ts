import { json } from "express";
import type { ErrorRequestHandler, Express } from "express";
import { accountPaths, resendCodePath, verificationCodePath } from "../../../shared/account-forms.ts";
import type { createAccountController } from "./account.controller.ts";

const rateLimitedPaths = [...Object.values(accountPaths), "/send-verification-email"].map((path) => `/api/auth${path}`);

export function registerAccountRoutes(app: Express, controller: ReturnType<typeof createAccountController>) {
  // Limit the same routes Better Auth receives, before it reads their request bodies.
  const parseJson = controller.verification === "code" ? [json({ limit: "8kb" })] : [];
  const codePaths = controller.verification === "code" ? [verificationCodePath, resendCodePath].map((path) => `/api/auth${path}`) : [];
  for (const path of [...rateLimitedPaths, ...codePaths]) app.post(path, controller.rateLimit, ...parseJson, controller.handleAuth);
  app.post("/api/auth/sign-out", ...parseJson, controller.handleAuth);
  app.get("/api/auth/verify-email", controller.handleAuth);
  app.get("/api/auth/reset-password/:token", controller.handleAuth);
  app.get("/api/auth/config", (_request, response) => response.set("Cache-Control", "no-store").json({ verification: controller.verification }));
  const handleBodyError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (typeof error === "object" && error && "type" in error && (error.type === "entity.parse.failed" || error.type === "entity.too.large")) {
      response.status(error.type === "entity.too.large" ? 413 : 400).json({ message: "The account request is invalid or too large." });
      return;
    }
    next(error);
  };
  app.use("/api/auth", handleBodyError);
  app.get("/api/session", controller.session);
  app.get("/api/admin/access", controller.requireSiteAdmin, (_request, response) => response.status(204).end());
}
