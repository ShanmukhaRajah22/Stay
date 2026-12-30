import { Router, json } from "express";
import type { ErrorRequestHandler, RequestHandler } from "express";
import type { createAiSearchController } from "./ai-search.controller.ts";

export function searchRoutes(search: RequestHandler, ai: ReturnType<typeof createAiSearchController>) {
  const router = Router();
  router.get("/", search);
  router.get("/ai", ai.status);
  router.post("/ai", json({ limit: "4kb" }), ai.ask);
  const handleBadBody: ErrorRequestHandler = (error: unknown, _request, response, next) => {
    if (typeof error === "object" && error !== null && "type" in error) {
      if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
        response.status(error.type === "entity.too.large" ? 413 : 400).json({ message: "Enter a short hotel search request." });
        return;
      }
    }
    next(error);
  };
  return router.use(handleBadBody);
}
