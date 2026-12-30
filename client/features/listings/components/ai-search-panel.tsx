import { ArrowRight, LoaderCircle, Plus, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { maxAiPromptLength } from "../../../../shared/ai-search.ts";
import { stayDates } from "../../../../shared/bookings.ts";
import { searchParamsForFilters } from "../../../../shared/search.ts";
import type { SearchFilters } from "../../../../shared/search.ts";
import { Button, Input } from "../../../components/ui/index.ts";
import { apiErrorMessage } from "../../../lib/api.ts";
import { aiSearchEnabled, askHotelSearch } from "../search.data.ts";

const examples = [
  { label: "Beach views", prompt: "Beach-view hotels in Panjim under ₹10,000 with Wi-Fi" },
  { label: "Jaipur on a budget", prompt: "Hotels in Jaipur under ₹5,000 per night with breakfast" },
  { label: "Family stays", prompt: "Hotels in Kochi for four guests with a pool and parking" },
];

export function AiSearchPanel() {
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState<boolean | undefined>();
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [filtersWaitingForDates, setFiltersWaitingForDates] = useState<SearchFilters | null>(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const promptField = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(2500)]);
    void aiSearchEnabled(signal).then((available) => { if (!controller.signal.aborted) setEnabled(available); });
    return () => controller.abort();
  }, []);

  function showResults(filters: SearchFilters) {
    void navigate({ pathname: "/", search: searchParamsForFilters(filters).toString(), hash: "#stays" });
  }

  function changePrompt(value: string) {
    setPrompt(value);
    setError("");
    setFiltersWaitingForDates(null);
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!enabled || pending) return;
    const request = prompt.trim();
    if (!request) {
      setError("Describe the hotel you’re looking for.");
      promptField.current?.focus();
      return;
    }
    setError("");
    setFiltersWaitingForDates(null);
    setPending(true);
    try {
      const answer = await askHotelSearch(request);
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
    <section aria-labelledby="ai-search-title" className="grid min-w-0 gap-5 rounded-[1.5rem] bg-brand-dark bg-[radial-gradient(ellipse_at_0%_0%,#315b47,transparent_65%)] p-5 text-white sm:gap-6 sm:p-7 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)] lg:gap-9 lg:p-8">
      <div className="self-center">
        <span className="mb-3 inline-flex items-center gap-2 text-xs font-bold text-sun"><Sparkles className="size-4" aria-hidden="true" /> AI hotel search</span>
        <h2 id="ai-search-title" className="font-display text-4xl leading-[.95] sm:text-5xl">Describe your<br className="hidden lg:block" /> ideal stay</h2>
        <p className="mt-3 max-w-[23rem] text-sm leading-relaxed text-white/85">Tell us where you’d like to go, your budget, and what matters to you.</p>
      </div>
      <div className="min-w-0">
        <form aria-label="AI hotel search" aria-busy={pending} onSubmit={ask} className="rounded-2xl bg-sand p-1.5 text-ink focus-within:ring-2 focus-within:ring-sun focus-within:ring-offset-2 focus-within:ring-offset-brand-dark">
          <label className="sr-only" htmlFor="ai-search-request">Describe your stay</label>
          <textarea ref={promptField} id="ai-search-request" aria-describedby="ai-search-help" rows={2} maxLength={maxAiPromptLength} required value={prompt} readOnly={pending}
            className="block field-sizing-content min-h-[4.5rem] max-h-40 w-full resize-none overflow-y-auto rounded-xl px-3 pt-3 pb-1 text-base leading-relaxed placeholder:text-stone-600 focus-visible:outline-none"
            onChange={(event) => changePrompt(event.target.value)} placeholder="Try: A quiet hotel in Panjim near the beach…" />
          <div className="flex justify-end px-1 pb-1">
            <button disabled={!enabled || pending} type="submit" className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-brand-dark px-4 text-sm font-bold text-white transition hover:bg-brand disabled:cursor-not-allowed disabled:opacity-60">
              {pending ? "Searching…" : "Find matches"}
              {pending ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : <ArrowRight className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </form>
        {enabled !== false && <div role="group" aria-label="Example searches" className="mt-3 flex flex-wrap gap-2">
          {examples.map((example) => (
            <button key={example.label} type="button" disabled={pending} onClick={() => { changePrompt(example.prompt); promptField.current?.focus(); }}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-white/25 px-3 text-xs font-semibold text-white/95 transition hover:border-sun hover:text-sun focus-visible:outline-sun disabled:opacity-60">
              <Plus className="size-3" aria-hidden="true" />{example.label}
            </button>
          ))}
        </div>}
        <p id="ai-search-help" className="mt-3 text-xs text-white/75">Keep personal details and booking references private.</p>
        {enabled !== true && <p role="status" className="mt-2 text-sm text-sun">{enabled === undefined ? "Checking AI search…" : "AI search is offline. You can still use the hotel filters above."}</p>}
        {filtersWaitingForDates && <form aria-label="AI search dates" onSubmit={searchDates} className="mt-4 grid gap-3 rounded-2xl bg-sand p-4 text-ink sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:items-end xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <p className="text-sm font-semibold sm:col-span-full" role="status">What are your check-in and check-out dates?</p>
          <Input id="ai-check-in" label="AI check-in" type="date" required value={checkIn} onChange={(event) => setCheckIn(event.target.value)} />
          <Input id="ai-check-out" label="AI check-out" type="date" required value={checkOut} onChange={(event) => setCheckOut(event.target.value)} />
          <div className="sm:col-span-full xl:col-span-1"><Button type="submit">Check availability</Button></div>
        </form>}
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
      </div>
    </section>
  );
}
