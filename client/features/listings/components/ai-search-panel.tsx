import { ChevronDown, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { maxAiPromptLength } from "../../../../shared/ai-search.ts";
import { stayDates } from "../../../../shared/bookings.ts";
import { searchParamsForFilters } from "../../../../shared/search.ts";
import type { SearchFilters } from "../../../../shared/search.ts";
import { Button, Input } from "../../../components/ui/index.ts";
import { apiErrorMessage } from "../../../lib/api.ts";
import { aiSearchEnabled, askHotelSearch } from "../search.data.ts";

export function AiSearchPanel() {
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState<boolean | undefined>();
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [filtersWaitingForDates, setFiltersWaitingForDates] = useState<SearchFilters | null>(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(2500)]);
    void aiSearchEnabled(signal).then((available) => { if (!controller.signal.aborted) setEnabled(available); });
    return () => controller.abort();
  }, []);

  function showResults(filters: SearchFilters) {
    void navigate({ pathname: "/", search: searchParamsForFilters(filters).toString(), hash: "#stays" });
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setFiltersWaitingForDates(null);
    setPending(true);
    try {
      const answer = await askHotelSearch(prompt);
      if (answer.kind === "needs-dates") setFiltersWaitingForDates(answer.filters);
      else showResults(answer.filters);
    } catch (failure) {
      setError(await apiErrorMessage(failure));
    } finally {
      setPending(false);
    }
  }

  function searchDates(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dates = stayDates.safeParse({ checkIn, checkOut });
    if (!dates.success) {
      setError(dates.error.issues[0].message);
      return;
    }
    if (!filtersWaitingForDates) return;
    setError("");
    setFiltersWaitingForDates(null);
    showResults({ ...filtersWaitingForDates, dates: dates.data });
  }

  return (
    <details className="group rounded-2xl border border-brand/20 bg-[#edf1e9] px-4 py-3 sm:px-5">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-3 rounded-lg font-bold text-brand-dark focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white"><Sparkles className="size-4" aria-hidden="true" /></span>
        <span>Search with AI</span>
        <span className="hidden font-medium text-stone-600 sm:inline">{enabled === false ? "Currently offline" : "Describe the stay you have in mind"}</span>
        <ChevronDown className="ml-auto size-4 group-open:rotate-180" aria-hidden="true" />
      </summary>
      {enabled ? (
        <div className="grid gap-3 border-t border-brand/15 pt-4">
          <form aria-label="AI hotel search" onSubmit={ask} className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Input id="ai-search-request" label="Describe your stay" aria-describedby="ai-search-help" maxLength={maxAiPromptLength} required value={prompt}
              onChange={(event) => setPrompt(event.target.value)} placeholder="Beach-view hotels in Panjim under ₹10,000 with Wi-Fi" />
            <Button disabled={pending} type="submit">{pending ? "Searching…" : "Find matches"}</Button>
          </form>
          <p id="ai-search-help" className="text-xs text-stone-600">Include hotel preferences only. Keep personal details and booking references private.</p>
          {filtersWaitingForDates && <form aria-label="AI search dates" onSubmit={searchDates} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <p className="text-sm font-semibold sm:col-span-full" role="status">What are your check-in and check-out dates?</p>
            <Input id="ai-check-in" label="AI check-in" type="date" required value={checkIn} onChange={(event) => setCheckIn(event.target.value)} />
            <Input id="ai-check-out" label="AI check-out" type="date" required value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
            <Button type="submit">Check availability</Button>
          </form>}
          {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
        </div>
      ) : <p role="status" className="py-2 text-sm text-stone-700">{enabled === undefined ? "Checking AI search…" : "AI search is offline. The regular filters are ready to use."}</p>}
    </details>
  );
}
