import { hotelSearchPlan } from "../../../shared/ai-search.ts";
import { HttpError } from "../../http/http-error.ts";
import { readSearchDates } from "./ai-search-dates.ts";
import type { createSearchService } from "./search.service.ts";

export type AnalyzeHotelRequest = (prompt: string, signal: AbortSignal) => Promise<unknown>;
export type AiSearchOptions = {
  analyze: AnalyzeHotelRequest;
  checkLimit: (key: string) => Promise<{ success: boolean; reset: number }>;
};

export const aiUnavailable = "AI search is temporarily unavailable. You can still use the hotel filters.";
export const aiLimitReached = "AI search has reached its limit. Try again later or use the hotel filters.";

export async function interpretHotelRequest(prompt: string, analyze: AnalyzeHotelRequest, now = new Date()) {
  if (/\b(?:my name is|guest name|account name|password|access token|session token|(?:booking|reservation|confirmation) (?:reference|number|code|id))\b/i.test(prompt)) {
    throw new HttpError(400, "Describe the hotel you want without account details or booking references.");
  }
  // Only send the guest's search text, with common private identifiers removed.
  const safePrompt = prompt
    .replace(/\bhttps?:\/\/\S+/gi, "[link removed]")
    .replace(/\b[\w.+%+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email removed]")
    .replace(/(?:\+\d{1,3}[\s.-]?)?(?<![\d-])\b[1-9]\d{4}[\s.-]?\d{5}\b(?![\d-])/g, "[phone removed]")
    .replace(/\bSTAY[- ]\d{3,}\b/gi, "[reference removed]")
    .replace(/\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi, "[reference removed]");
  let output: unknown;
  try {
    output = await analyze(safePrompt, AbortSignal.timeout(8000));
  } catch (error) {
    if (error instanceof HttpError && error.status === 429) throw error;
    throw new HttpError(503, aiUnavailable);
  }
  const plan = hotelSearchPlan.safeParse(output);
  if (!plan.success) throw new HttpError(503, aiUnavailable);

  // Dates come from the guest's words and calendar parsing, never from the model.
  const { dates, mentionsDates } = readSearchDates(safePrompt, now);
  const asksAboutRooms = /\b(?:availability|vacanc(?:y|ies)|available (?:rooms?|hotels?)|(?:rooms?|hotels?) (?:are )?(?:available|left|free)|(?:this|next) weekend)\b/i.test(safePrompt);
  const browseRequest = /^\s*(?:browse|find|show|list|fetch)\b/i.test(safePrompt);
  const needsDates = !dates && (mentionsDates || asksAboutRooms || (plan.data.availabilityRequested && !browseRequest));
  const filters = { ...plan.data.filters, dates };
  return { filters, needsDates };
}

export function createAiSearchService(search: ReturnType<typeof createSearchService>, analyze: AnalyzeHotelRequest, now: () => Date) {
  return async (prompt: string) => {
    const { filters, needsDates } = await interpretHotelRequest(prompt, analyze, now());
    if (needsDates) return { kind: "needs-dates", filters } as const;
    return { kind: "results", filters, results: await search.search(filters) } as const;
  };
}
