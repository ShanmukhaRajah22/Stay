import { useEffect, useRef } from "react";
import { useLoaderData, useNavigation, useSearchParams } from "react-router-dom";
import { Pagination } from "../../../components/ui/pagination.tsx";
import { AiSearchPanel } from "../components/ai-search-panel.tsx";
import { Destinations } from "../components/destinations.tsx";
import { HotelCard } from "../components/hotel-card.tsx";
import { SearchForm } from "../components/search-form.tsx";
import { StayHero } from "../components/stay-hero.tsx";
import { loadHotelSearch } from "../search.data.ts";

export function PublicListings() {
  const { results, error, aiEnabled } = useLoaderData<typeof loadHotelSearch>();
  const [params] = useSearchParams();
  const navigation = useNavigation();
  const criteria = new URLSearchParams(params);
  criteria.delete("page");
  const heading = useRef<HTMLHeadingElement>(null);
  const currentPage = results?.page;
  const previousPage = useRef(currentPage);

  useEffect(() => {
    if (previousPage.current !== undefined && currentPage !== previousPage.current) heading.current?.focus();
    previousPage.current = currentPage;
  }, [currentPage]);

  function pageLink(page: number) {
    const query = new URLSearchParams(criteria);
    if (page > 1) query.set("page", String(page));
    return { pathname: "/", search: query.toString() };
  }

  return (
    <section className="w-full" aria-labelledby="hotel-heading">
      <StayHero />
      <div id="hotel-filters" className="relative z-10 mx-auto -mt-5 grid max-w-[72rem] scroll-mt-6 gap-3 px-2 sm:-mt-9 sm:px-5 lg:px-0">
        <SearchForm key={criteria.toString()} criteria={criteria} error={error} />
        <AiSearchPanel enabled={aiEnabled} />
      </div>
      {results && <section id="stays" className="mt-11 grid scroll-mt-6 gap-4 sm:mt-14" aria-labelledby="search-results-heading" aria-busy={navigation.state === "loading"}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 ref={heading} tabIndex={-1} id="search-results-heading" className="font-display text-5xl leading-none sm:text-6xl">Search results</h2>
          <p role="status" className="text-sm text-stone-600">
            {navigation.state === "loading" ? "Updating results…" : `${results.total} ${results.total === 1 ? "hotel" : "hotels"}`}
          </p>
        </div>
        {!results.availabilityChecked && <p className="text-sm text-stone-600">Add dates to check availability.</p>}
        {results.hotels.length === 0 ? <p className="rounded-2xl border border-stone-200 bg-white p-6 text-stone-600">
          {criteria.size > 0 ? "No hotels match these filters. Try changing the dates or preferences." : "No hotels have been published yet."}
        </p> : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {results.hotels.map((hotel) => <li key={hotel.id}><HotelCard hotel={hotel} /></li>)}
          </ul>
        )}
        <Pagination page={results.page} totalPages={results.totalPages} toPage={pageLink} label="Search result pages" />
      </section>}
      <Destinations />
    </section>
  );
}
