import { redirect } from "react-router-dom";
import type { LoaderFunctionArgs } from "react-router-dom";
import { aiSearchResponse } from "../../../shared/ai-search.ts";
import { parseSearchQuery, searchResults } from "../../../shared/search.ts";
import { apiRequest, jsonRequest } from "../../lib/api.ts";

async function aiSearchEnabled(signal: AbortSignal) {
  try {
    const response = await fetch("/api/search/ai", { signal });
    if (!response.ok) return false;
    const status = await response.json();
    return status?.enabled === true;
  } catch {
    return false;
  }
}

export async function askHotelSearch(prompt: string) {
  const response = await apiRequest("/api/search/ai", jsonRequest("POST", { prompt }));
  return aiSearchResponse.parse(await response.json());
}

export async function loadHotelSearch({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const input = parseSearchQuery(url.searchParams);
  if (!input.success) return { results: null, error: input.error.issues[0].message, aiEnabled: await aiSearchEnabled(request.signal) };

  const [response, aiEnabled] = await Promise.all([
    apiRequest(`/api/search${url.search}`, { signal: request.signal }), aiSearchEnabled(request.signal),
  ]);
  const results = searchResults.parse(await response.json());
  if (input.data.page !== results.page) {
    if (results.page === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(results.page));
    return redirect(`/${url.search}`);
  }
  return { results, error: null, aiEnabled };
}
