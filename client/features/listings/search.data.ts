import { redirect } from "react-router-dom";
import type { LoaderFunctionArgs } from "react-router-dom";
import { parseSearchQuery, searchResults } from "../../../shared/search.ts";
import { apiRequest } from "../../lib/api.ts";

export async function loadHotelSearch({ request }: LoaderFunctionArgs) {
  const url = new URL(request.url);
  const input = parseSearchQuery(url.searchParams);
  if (!input.success) return { results: null, error: input.error.issues[0].message };

  const response = await apiRequest(`/api/search${url.search}`, { signal: request.signal });
  const results = searchResults.parse(await response.json());
  if (input.data.page !== results.page) {
    if (results.page === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(results.page));
    return redirect(`/${url.search}`);
  }
  return { results, error: null };
}
