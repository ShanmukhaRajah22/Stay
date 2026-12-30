import { Search, Sparkles } from "lucide-react";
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
    <section aria-labelledby="ai-search-title" className="grid gap-3 rounded-[1.35rem] border border-brand/15 bg-[#edf1e9] p-4 sm:p-5">
      <div className="flex items-center gap-3 text-brand-dark">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand text-white"><Sparkles className="size-4" aria-hidden="true" /></span>
        <h2 id="ai-search-title" className="font-bold">Search with AI</h2>
      </div>
      <form aria-label="AI hotel search" aria-busy={pending} onSubmit={ask} className="grid min-w-0 gap-2 rounded-xl border border-brand/20 bg-white p-1.5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="sr-only" htmlFor="ai-search-request">Describe your stay</label>
        <input id="ai-search-request" aria-describedby="ai-search-help" maxLength={maxAiPromptLength} required value={prompt}
          className="min-h-11 min-w-0 rounded-lg px-3 py-2 text-base placeholder:text-stone-600 focus-visible:outline-offset-0"
          onChange={(event) => setPrompt(event.target.value)} placeholder="Beach stays under ₹10,000" />
        <Button disabled={!enabled || pending} type="submit"><Search className="mr-2 size-4" aria-hidden="true" />{pending ? "Searching…" : "Find matches"}</Button>
      </form>
      <p id="ai-search-help" className="text-xs text-stone-600">Describe your hotel preferences. Keep personal details and booking references private.</p>
      {enabled !== true && <p role="status" className="text-sm text-stone-700">{enabled === undefined ? "Checking AI search…" : "AI search is offline. You can still use the hotel filters above."}</p>}
      {filtersWaitingForDates && <form aria-label="AI search dates" onSubmit={searchDates} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <p className="text-sm font-semibold sm:col-span-full" role="status">What are your check-in and check-out dates?</p>
        <Input id="ai-check-in" label="AI check-in" type="date" required value={checkIn} onChange={(event) => setCheckIn(event.target.value)} />
        <Input id="ai-check-out" label="AI check-out" type="date" required value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
        <Button type="submit">Check availability</Button>
      </form>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </section>
  );
}
