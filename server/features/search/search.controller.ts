import type { RequestHandler } from "express";
import { parseSearchQuery } from "../../../shared/search.ts";
import type { createSearchService } from "./search.service.ts";

export function createSearchController(service: ReturnType<typeof createSearchService>): RequestHandler {
  return async (request, response) => {
    const params = new URL(request.originalUrl, "http://localhost").searchParams;
    const input = parseSearchQuery(params);
    if (!input.success) {
      response.status(400).json({ message: input.error.issues[0].message });
      return;
    }
    response.json(await service.search(input.data.filters, input.data.page));
  };
}
