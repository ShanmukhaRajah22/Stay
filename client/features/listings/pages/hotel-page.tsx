import { ArrowDown, ArrowLeft, CarFront, Coffee, MapPin, Snowflake, Star, Utensils, Waves, Wifi } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { Link, useLoaderData, useLocation } from "react-router-dom";
import { amenities } from "../../../../shared/listings.ts";
import { formatInr } from "../../../lib/stay-format.ts";
import { HotelGallery } from "../components/hotel-gallery.tsx";
import { ReviewSection } from "../components/review-section.tsx";
import { RoomTypeCard } from "../components/room-type-card.tsx";
import { loadPublicListing } from "../listing.data.ts";

const ListingMap = lazy(() => import("../components/listing-map.tsx"));
const amenityIcons = { wifi: Wifi, parking: CarFront, breakfast: Coffee, pool: Waves, "air-conditioning": Snowflake, restaurant: Utensils };

export function PublicListing() {
  const { hotel, reviews } = useLoaderData<typeof loadPublicListing>();
  const { hash, state } = useLocation();
  const browseSearch = typeof state?.browseSearch === "string" ? state.browseSearch : "";
  const address = hotel.address || hotel.city;
  const lowestRate = hotel.roomTypes.length > 0 ? Math.min(...hotel.roomTypes.map((room) => room.nightlyRatePaise)) : null;
  const canBook = Boolean(hotel.timeZone) && lowestRate !== null;

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [hotel.id, hash]);

  return (
    <article className="min-w-0 w-full">
      <Link to={{ pathname: "/", search: browseSearch, hash: "#stays" }} className="inline-flex min-h-9 items-center gap-2 text-sm font-bold text-brand hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" /> Back to hotels
      </Link>
      <header className="mt-3">
        <h1 className="max-w-5xl font-display text-5xl leading-[0.95] text-brand-dark wrap-break-word sm:text-7xl lg:text-[5.5rem]">{hotel.name}</h1>
        <div className="mt-4 flex flex-wrap items-baseline gap-x-5 gap-y-2 text-sm">
          {address && <p className="flex items-start gap-1.5 text-stone-600"><MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />{hotel.city || address}</p>}
          <a href="#reviews" className="inline-flex min-h-7 items-center gap-1.5 font-semibold text-brand underline underline-offset-4">
            <Star className={`size-4 ${reviews?.average != null ? "fill-current" : ""}`} aria-hidden="true" />
            {reviews?.average != null ? `${reviews.average.toFixed(1)} (${reviews.count} ${reviews.count === 1 ? "review" : "reviews"})` : "Guest reviews"}
          </a>
        </div>
      </header>
      <HotelGallery name={hotel.name} photos={hotel.photos} />
      <nav aria-label="On this page" className="mt-3 flex flex-wrap gap-x-6 border-b border-stone-200 text-sm font-bold text-brand-dark sm:mt-5 sm:gap-x-8">
        {hotel.amenities.length > 0 && <a href="#amenities" className="inline-flex min-h-12 items-center hover:underline">Amenities</a>}
        <a href="#rooms" className="inline-flex min-h-12 items-center hover:underline">Rooms</a>
        <a href="#reviews" className="inline-flex min-h-12 items-center hover:underline">Reviews</a>
        {hotel.pin && <a href="#location" className="inline-flex min-h-12 items-center hover:underline">Location</a>}
      </nav>
      <div className="mt-6 grid gap-8 lg:mt-9 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
        <aside aria-label="Booking summary" className="self-start rounded-[1.5rem] border border-brand/15 bg-[#edf1e9] p-5 sm:p-6 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
          {lowestRate !== null && <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-stone-700">
            From <strong className="font-display text-4xl font-normal leading-none text-brand-dark">{formatInr(lowestRate)}</strong> / night
          </p>}
          {canBook ? <>
            <p className="mt-3 text-sm leading-relaxed text-stone-700">Choose a room type, then add your dates to check availability.</p>
            <a href="#rooms" className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-3 py-2 text-sm font-bold text-white hover:bg-brand-dark">Explore rooms <ArrowDown className="size-4" aria-hidden="true" /></a>
          </> : <p className="text-sm leading-relaxed text-stone-700">This hotel is not taking bookings yet.</p>}
        </aside>
        <div className="grid min-w-0 gap-10 sm:gap-12 lg:col-start-1 lg:row-start-1">
          {hotel.amenities.length > 0 && <section id="amenities" aria-labelledby="amenities-heading" className="scroll-mt-6">
            <h2 id="amenities-heading" className="font-display text-4xl sm:text-5xl">Amenities</h2>
            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {hotel.amenities.map((amenity) => {
                const Icon = amenityIcons[amenity];
                return <li key={amenity} className="flex min-h-12 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-semibold"><Icon className="size-4 shrink-0 text-brand" aria-hidden="true" />{amenities[amenity]}</li>;
              })}
            </ul>
          </section>}
          <section id="rooms" className="scroll-mt-6" aria-labelledby="rooms-heading">
            <h2 id="rooms-heading" className="font-display text-4xl sm:text-5xl">Room types</h2>
            <ul className="mt-4 grid gap-3">{hotel.roomTypes.map((room) => (
              <RoomTypeCard key={room.id} room={room} canBook={canBook} />
            ))}</ul>
          </section>
          <ReviewSection key={hotel.id} listingId={hotel.id} reviews={reviews} />
          {hotel.pin && <section id="location" className="scroll-mt-6" aria-labelledby="location-heading">
            <h2 id="location-heading" className="font-display text-4xl sm:text-5xl">Location</h2>
            {address && <p className="mt-1 text-sm text-stone-600">{address}</p>}
            <div className="mt-4 rounded-2xl border border-stone-200 bg-white p-2">
              <Suspense fallback={<p role="status" className="grid h-72 place-items-center rounded-xl bg-linen text-sm sm:h-80">Loading map…</p>}><ListingMap pin={hotel.pin} /></Suspense>
            </div>
          </section>}
        </div>
      </div>
    </article>
  );
}
