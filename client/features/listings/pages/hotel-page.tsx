import { lazy, Suspense } from "react";
import { Link, useLoaderData } from "react-router-dom";
import { amenities } from "../../../../shared/listings.ts";
import { HotelGallery } from "../components/hotel-gallery.tsx";
import { RoomTypeCard } from "../components/room-type-card.tsx";
import { loadPublicListing } from "../listing.data.ts";

const ListingMap = lazy(() => import("../components/listing-map.tsx"));

export function PublicListing() {
  const hotel = useLoaderData<typeof loadPublicListing>();
  return (
    <article className="w-full">
      <Link to="/" className="text-sm font-medium text-brand underline underline-offset-4">All hotels</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{hotel.name}</h1>
      <p className="mt-2 text-stone-600">{[hotel.address, hotel.city].filter(Boolean).join(", ")}</p>
      <HotelGallery name={hotel.name} photos={hotel.photos} />
      {hotel.amenities.length > 0 && <section className="mt-9" aria-label="Amenities">
        <h2 className="text-2xl font-semibold tracking-tight">Amenities</h2>
        <ul className="mt-3 flex flex-wrap gap-2">{hotel.amenities.map((amenity) => <li key={amenity} className="rounded-full border border-stone-200 bg-white px-4 py-2 text-sm">{amenities[amenity]}</li>)}</ul>
      </section>}
      <section className="mt-9" aria-label="Room types">
        <h2 className="mb-3 text-2xl font-semibold tracking-tight">Room types</h2>
        <ul className="grid gap-3 sm:grid-cols-2">{hotel.roomTypes.map((room) => (
          <RoomTypeCard key={room.id} room={room} canBook={Boolean(hotel.timeZone)} />
        ))}</ul>
        {!hotel.timeZone && <p className="mt-3 text-sm text-stone-600">This hotel is not taking bookings yet.</p>}
      </section>
      {hotel.pin && <section className="mt-9" aria-label="Location">
        <h2 className="mb-3 text-2xl font-semibold tracking-tight">Location</h2>
        <Suspense fallback={<p>Loading map…</p>}><ListingMap pin={hotel.pin} /></Suspense>
      </section>}
    </article>
  );
}
