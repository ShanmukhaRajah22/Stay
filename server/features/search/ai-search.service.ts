import { hotelSearchPlan } from "../../../shared/ai-search.ts";
import { stayDates } from "../../../shared/bookings.ts";
import { HttpError } from "../../http/http-error.ts";
import type { createSearchService } from "./search.service.ts";

export type AnalyzeHotelRequest = (prompt: string, signal: AbortSignal) => Promise<unknown>;
export type AiSearchOptions = {
  analyze: AnalyzeHotelRequest;
  checkLimit: (key: string) => Promise<{ success: boolean; reset: number }>;
};

export const aiUnavailable = "AI search is temporarily unavailable. You can still use the hotel filters.";
export const aiLimitReached = "AI search has reached its limit. Try again later or use the hotel filters.";

export async function interpretHotelRequest(prompt: string, analyze: AnalyzeHotelRequest) {
  // Only send the guest's search text, with common private identifiers removed.
  const safePrompt = prompt
    .replace(/\bhttps?:\/\/\S+/gi, "[link removed]")
    .replace(/\b[\w.+%+-]+@[\w.-]+\.[a-z]{2,}\b/gi, "[email removed]")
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

  // Only accept exact dates supplied by the guest. The model cannot invent dates.
  const dateStrings = safePrompt.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  const dates = dateStrings.length === 2 ? stayDates.safeParse({ checkIn: dateStrings[0], checkOut: dateStrings[1] }) : undefined;
  const asksAboutNights = /\b(?:availability|vacancy|vacancies|available (?:rooms?|hotels?)|(?:rooms?|hotels?) (?:are )?available|check[ -]?(?:in|out)|tonight|tomorrow|(?:this|next) weekend)\b/i.test(safePrompt);
  const mentionsBookingDates = /\b(?:dates?|book|booking|reserve|reservation|weekend|next (?:week|month)|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december)\b/i.test(safePrompt);
  // Nightly prices and party size alone can be browsing filters.
  const checksAvailability = asksAboutNights || dateStrings.length > 0 || (plan.data.availabilityRequested && mentionsBookingDates);
  const needsDates = checksAvailability && !dates?.success;
  const filters = { ...plan.data.filters, dates: dates?.success ? dates.data : undefined };
  return { filters, needsDates };
}

export function createAiSearchService(search: ReturnType<typeof createSearchService>, analyze: AnalyzeHotelRequest) {
  return async (prompt: string) => {
    const { filters, needsDates } = await interpretHotelRequest(prompt, analyze);
    if (needsDates) return { kind: "needs-dates", filters } as const;
    return { kind: "results", filters, results: await search.search(filters) } as const;
  };
}
