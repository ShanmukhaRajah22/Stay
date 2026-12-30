import { Link } from "react-router-dom";
import type { SearchHotel } from "../../../../shared/search.ts";
import { formatInr } from "../../../lib/stay-format.ts";

export function HotelCard({ hotel }: { hotel: SearchHotel }) {
  const titleId = `hotel-${hotel.id}`;
  return (
    <Link to={`/hotels/${hotel.id}`} aria-labelledby={titleId} className="group block h-full overflow-hidden rounded-2xl border border-stone-200 bg-white transition hover:border-brand/60 hover:shadow-md">
      {hotel.coverUrl && <img src={hotel.coverUrl} alt="" loading="lazy" className="aspect-[4/3] w-full bg-stone-100 object-cover" />}
      <div className="p-5">
        <h3 id={titleId} className="text-xl font-semibold tracking-tight group-hover:text-brand">{hotel.name}</h3>
        <p className="mt-1 text-sm text-stone-600">{hotel.city || hotel.address}</p>
        <ul aria-label="Matching Room Types" className="mt-4 divide-y divide-stone-100 border-t border-stone-100">
          {hotel.roomTypes.map((room) => (
            <li key={room.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm">
              <div>
                <p className="font-medium">{room.name}</p>
                <p className="text-stone-600">Up to {room.maxPartySize} {room.maxPartySize === 1 ? "guest" : "guests"}{room.beachView && " · Beach view"}</p>
              </div>
              <p className="font-semibold text-brand">{formatInr(room.nightlyRatePaise)} <span className="font-normal text-stone-600">/ night</span></p>
            </li>
          ))}
        </ul>
      </div>
    </Link>
  );
}
