import { lazy, Suspense } from "react";
import { isRouteErrorResponse, Link, useLoaderData, useRouteError } from "react-router-dom";
import type { LoaderFunctionArgs } from "react-router-dom";
import { z } from "zod";
import { amenities, listingDetail, listingSummary } from "../shared/listings.ts";
import { apiRequest } from "./api.ts";
import { formatInr } from "./stay-format.ts";

const ListingMap = lazy(() => import("./listing-map.tsx"));

export async function loadPublicListings() {
  return z.array(listingSummary).parse(await (await apiRequest("/api/listings")).json());
}

export async function loadPublicListing({ params }: LoaderFunctionArgs) {
  return listingDetail.parse(await (await apiRequest(`/api/listings/${encodeURIComponent(params.id ?? "")}`)).json());
}

export function PublicListings() {
  const listings = useLoaderData<typeof loadPublicListings>();
  return (
    <section className="w-full" aria-labelledby="hotel-heading">
      <h1 id="hotel-heading" className="mb-7 text-4xl font-semibold tracking-tight sm:text-5xl">Find a hotel</h1>
      {listings.length === 0 ? <p className="rounded-2xl border border-stone-200 bg-white p-7 text-stone-600">No hotels have been published yet.</p> : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {listings.map((listing) => <li key={listing.id}>
            <Link className="group block overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-brand/60 hover:shadow-md" to={`/hotels/${listing.id}`}>
              {listing.coverUrl && <img src={listing.coverUrl} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />}
              <div className="p-5">
                <h2 className="text-xl font-semibold tracking-tight group-hover:text-brand">{listing.name}</h2>
                <p className="mt-2 text-sm text-stone-600">{listing.city || listing.address}</p>
              </div>
            </Link>
          </li>)}
        </ul>
      )}
    </section>
  );
}

export function PublicListing() {
  const hotel = useLoaderData<typeof loadPublicListing>();
  return (
    <article className="w-full">
      <Link to="/" className="text-sm font-medium text-brand underline underline-offset-4">All hotels</Link>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight sm:text-5xl">{hotel.name}</h1>
      <p className="mt-2 text-stone-600">{[hotel.address, hotel.city].filter(Boolean).join(", ")}</p>
      <div className="mt-7 grid gap-3 overflow-hidden rounded-2xl sm:grid-cols-3 sm:grid-rows-2">
        {hotel.photos.map((photo, position) => (
          <img key={photo.id} src={photo.url} alt={`${hotel.name}, photo ${position + 1}`}
            className={position === 0 ? "h-full min-h-48 w-full object-cover sm:col-span-2 sm:row-span-2" : "h-44 w-full object-cover"} />
        ))}
      </div>
      {hotel.amenities.length > 0 && <section className="mt-9" aria-label="Amenities">
        <h2 className="text-2xl font-semibold tracking-tight">Amenities</h2>
        <ul className="mt-3 flex flex-wrap gap-2">{hotel.amenities.map((amenity) => <li key={amenity} className="rounded-full border border-stone-200 bg-white px-4 py-2 text-sm">{amenities[amenity]}</li>)}</ul>
      </section>}
      <section className="mt-9" aria-label="Room types">
        <h2 className="mb-3 text-2xl font-semibold tracking-tight">Room types</h2>
        <ul className="grid gap-3 sm:grid-cols-2">{hotel.roomTypes.map((room) => (
          <li key={room.id} className="rounded-xl border border-stone-200 bg-white p-5">
            <h3 className="text-lg font-semibold">{room.name}</h3>
            <p className="mt-1 text-sm text-stone-600">Up to {room.maxPartySize} {room.maxPartySize === 1 ? "guest" : "guests"}{room.beachView ? " · Beach view" : ""}</p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="font-semibold text-brand">{formatInr(room.nightlyRatePaise)} <span className="text-sm font-normal text-stone-600">per night</span></p>
              {hotel.timeZone && <Link to={`/book/${room.id}`} aria-label={`Reserve ${room.name}`} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Reserve room</Link>}
            </div>
          </li>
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

export function ListingRouteError() {
  const error = useRouteError();
  return (
    <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7">
      <h1 className="text-2xl font-semibold">{isRouteErrorResponse(error) && error.status === 404 ? "Hotel listing not found" : "Could not load hotel listings"}</h1>
      <Link to="/" className="mt-4 inline-block text-brand underline">Back to hotels</Link>
    </section>
  );
}
