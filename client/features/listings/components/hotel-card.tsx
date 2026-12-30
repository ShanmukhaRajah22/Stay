import { Link, useLocation } from "react-router-dom";
import { ArrowUpRight, MapPin } from "lucide-react";
import type { SearchHotel } from "../../../../shared/search.ts";
import { formatInr } from "../../../lib/stay-format.ts";

export function HotelCard({ hotel }: { hotel: SearchHotel }) {
  const titleId = `hotel-${hotel.id}`;
  const { search } = useLocation();
  return (
    <Link to={`/hotels/${hotel.id}`} state={{ browseSearch: search }} aria-labelledby={titleId} className="group block h-full overflow-hidden rounded-[1.35rem] border border-stone-200 bg-white transition hover:border-brand/45 hover:shadow-md">
      {hotel.coverUrl && <div className="relative overflow-hidden">
        <img src={hotel.coverUrl} alt="" loading="lazy" className="aspect-[5/3] w-full bg-stone-100 object-cover transition duration-500 group-hover:scale-105 motion-reduce:transform-none" />
        <span aria-hidden="true" className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-white text-brand-dark shadow-sm"><ArrowUpRight className="size-4" /></span>
      </div>}
      <div className="p-5">
        <p className="mb-1 flex items-center gap-1 text-xs font-semibold tracking-wide text-stone-600"><MapPin className="size-3.5 text-brand" aria-hidden="true" />{hotel.city || hotel.address}</p>
        <h3 id={titleId} className="font-display text-3xl leading-tight group-hover:text-brand">{hotel.name}</h3>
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
