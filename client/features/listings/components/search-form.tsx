import { useState } from "react";
import { Search } from "lucide-react";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { amenities, maxNightlyRatePaise } from "../../../../shared/listings.ts";
import { Button, Input } from "../../../components/ui/index.ts";
import { paiseToRupees } from "../../../lib/stay-format.ts";

const textFields = ["location", "checkIn", "checkOut", "partySize", "maxRate"] as const;

export function SearchForm({ criteria, error }: { criteria: URLSearchParams; error: string | null }) {
  const [, setSearchParams] = useSearchParams();
  const [fields, setFields] = useState(() => ({
    location: criteria.get("location") ?? "",
    checkIn: criteria.get("checkIn") ?? "",
    checkOut: criteria.get("checkOut") ?? "",
    partySize: criteria.get("partySize") ?? "",
    maxRate: criteria.get("maxRate") ?? "",
  }));
  const [selectedAmenities, setSelectedAmenities] = useState(() => criteria.getAll("amenity"));
  const [beachView, setBeachView] = useState(() => criteria.get("beachView") === "true");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = new URLSearchParams();
    for (const field of textFields) {
      const value = fields[field].trim();
      if (value) {
        const isNumber = field === "partySize" || field === "maxRate";
        query.set(field, isNumber ? String(Number(value)) : value);
      }
    }
    for (const item of selectedAmenities) query.append("amenity", item);
    if (beachView) query.set("beachView", "true");
    setSearchParams(query);
  }

  return (
    <form aria-label="Hotel search" onSubmit={submit} className="grid gap-4 rounded-[1.5rem] border border-stone-200/80 bg-white p-4 shadow-[0_18px_45px_-34px_#152e25] sm:p-5">
      <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
        <div className="min-[380px]:col-span-2 md:col-span-1 xl:col-span-2">
          <Input id="search-location" label="Location" placeholder="City or address" maxLength={100} value={fields.location}
            onChange={(event) => setFields({ ...fields, location: event.target.value })} />
        </div>
        <Input id="search-check-in" label="Check-in" type="date" value={fields.checkIn}
          onChange={(event) => setFields({ ...fields, checkIn: event.target.value })} />
        <Input id="search-check-out" label="Check-out" type="date" value={fields.checkOut}
          onChange={(event) => setFields({ ...fields, checkOut: event.target.value })} />
        <Input id="search-guests" label="Guests" type="number" min="1" step="1" placeholder="Any" value={fields.partySize}
          onChange={(event) => setFields({ ...fields, partySize: event.target.value })} />
        <Input id="search-budget" label="Max per night (₹)" type="number" min="0.01" max={paiseToRupees(maxNightlyRatePaise)}
          step="0.01" placeholder="Any" value={fields.maxRate} onChange={(event) => setFields({ ...fields, maxRate: event.target.value })} />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-5 border-t border-stone-100 pt-4">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Amenities</legend>
            <div className="flex flex-wrap gap-x-4">
              {Object.entries(amenities).map(([id, name]) => (
                <label key={id} className="inline-flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-brand" checked={selectedAmenities.includes(id)}
                    onChange={(event) => setSelectedAmenities(event.target.checked
                      ? [...selectedAmenities, id] : selectedAmenities.filter((item) => item !== id))} />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1 text-sm font-semibold">Room features</legend>
            <label className="inline-flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-brand" checked={beachView}
                onChange={(event) => setBeachView(event.target.checked)} />
              Beach view
            </label>
          </fieldset>
        </div>
        <div className="flex w-full items-center gap-4 sm:w-auto">
          {criteria.size > 0 && <Link to="/" className="shrink-0 text-sm font-medium text-brand underline underline-offset-4">Clear filters</Link>}
          <Button type="submit"><Search className="mr-2 size-4" aria-hidden="true" /> Search hotels</Button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    </form>
  );
}
