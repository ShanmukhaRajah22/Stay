import { Link } from "react-router-dom";
import type { ListingSummary } from "../../../../shared/listings.ts";

export function HotelCard({ listing }: { listing: ListingSummary }) {
  return (
    <Link to={`/hotels/${listing.id}`} className="group block overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-brand/60 hover:shadow-md">
      {listing.coverUrl && <img src={listing.coverUrl} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />}
      <div className="p-5">
        <h2 className="text-xl font-semibold tracking-tight group-hover:text-brand">{listing.name}</h2>
        <p className="mt-2 text-sm text-stone-600">{listing.city || listing.address}</p>
      </div>
    </Link>
  );
}
