import type { RequestHandler } from "express";
import { aiSearchRequest } from "../../../shared/ai-search.ts";
import { HttpError } from "../../http/http-error.ts";
import { requireSameOrigin } from "../../http/request.ts";
import { aiLimitReached, aiUnavailable, createAiSearchService } from "./ai-search.service.ts";
import type { AiSearchOptions } from "./ai-search.service.ts";
import type { createSearchService } from "./search.service.ts";

export function createAiSearchController(search: ReturnType<typeof createSearchService>, origin: string, now: () => Date, options?: AiSearchOptions) {
  const runSearch = options && createAiSearchService(search, options.analyze, now);
  const status: RequestHandler = (_request, response) => response.json({ enabled: Boolean(runSearch) });

  const ask: RequestHandler = async (request, response) => {
    response.set("Cache-Control", "no-store");
    try {
      requireSameOrigin(request, origin);
      if (!options || !runSearch) throw new HttpError(503, "AI search is disabled. You can still use the hotel filters.");
      const input = aiSearchRequest.safeParse(request.body);
      if (!input.success) throw new HttpError(400, input.error.issues[0].message);
      const limit = await options.checkLimit(request.ip ?? "unknown").catch(() => { throw new HttpError(503, aiUnavailable); });
      if (!limit.success) {
        response.set("Retry-After", String(Math.max(1, Math.ceil((limit.reset - Date.now()) / 1000))));
        throw new HttpError(429, aiLimitReached);
      }
      response.json(await runSearch(input.data.prompt));
    } catch (error) {
      if (!(error instanceof HttpError)) throw error;
      response.status(error.status).json({ message: error.message });
    }
  };
  return { status, ask };
}
