import { Link } from "react-router-dom";
import type { ListingDetail } from "../../../../shared/listings.ts";
import { formatInr } from "../../../lib/stay-format.ts";

export function RoomTypeCard({ room, canBook }: { room: ListingDetail["roomTypes"][number]; canBook: boolean }) {
  return (
    <li className="rounded-xl border border-stone-200 bg-white p-5">
      <h3 className="text-lg font-semibold">{room.name}</h3>
      <p className="mt-1 text-sm text-stone-600">
        Up to {room.maxPartySize} {room.maxPartySize === 1 ? "guest" : "guests"}{room.beachView ? " · Beach view" : ""}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="font-semibold text-brand">
          {formatInr(room.nightlyRatePaise)} <span className="text-sm font-normal text-stone-600">per night</span>
        </p>
        {canBook && <Link to={`/book/${room.id}`} aria-label={`Reserve ${room.name}`} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Reserve room</Link>}
      </div>
    </li>
  );
}
