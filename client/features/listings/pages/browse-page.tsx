import { useLoaderData } from "react-router-dom";
import { HotelCard } from "../components/hotel-card.tsx";
import { loadPublicListings } from "../listing.data.ts";

export function PublicListings() {
  const listings = useLoaderData<typeof loadPublicListings>();
  return (
    <section className="w-full" aria-labelledby="hotel-heading">
      <h1 id="hotel-heading" className="mb-7 text-4xl font-semibold tracking-tight sm:text-5xl">Find a hotel</h1>
      {listings.length === 0 ? <p className="rounded-2xl border border-stone-200 bg-white p-7 text-stone-600">No hotels have been published yet.</p> : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => <li key={listing.id}><HotelCard listing={listing} /></li>)}
        </ul>
      )}
    </section>
  );
}
