import { z } from "zod";
import { searchFilters, searchResults } from "./search.ts";

export const groqSearchModels = ["openai/gpt-oss-20b", "openai/gpt-oss-120b"] as const;
export const maxAiPromptLength = 400;
export const aiSearchRequest = z.strictObject({ prompt: z.string().trim().min(1, "Describe the stay you want.").max(maxAiPromptLength) });
export const hotelSearchPlan = z.strictObject({
  availabilityRequested: z.boolean(),
  filters: searchFilters.omit({ dates: true }),
});
export const aiSearchResponse = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("needs-dates"), filters: searchFilters }),
  z.object({ kind: z.literal("results"), filters: searchFilters, results: searchResults }),
]);

export type GroqSearchModel = typeof groqSearchModels[number];
