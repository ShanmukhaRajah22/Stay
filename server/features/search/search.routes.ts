import { Router } from "express";
import type { RequestHandler } from "express";

export function searchRoutes(search: RequestHandler) {
  return Router().get("/", search);
}
