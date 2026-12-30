import { ArrowUpRight, BedDouble, UsersRound, Waves } from "lucide-react";
import { Link } from "react-router-dom";
import type { ListingDetail } from "../../../../shared/listings.ts";
import { formatInr } from "../../../lib/stay-format.ts";

export function RoomTypeCard({ room, canBook }: { room: ListingDetail["roomTypes"][number]; canBook: boolean }) {
  return (
    <li className="grid gap-4 rounded-2xl border border-stone-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
      <div className="flex min-w-0 gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-linen text-brand"><BedDouble className="size-5" aria-hidden="true" /></div>
        <div className="min-w-0">
          <h3 className="text-lg font-bold wrap-break-word">{room.name}</h3>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600">
            <span className="inline-flex items-center gap-1.5"><UsersRound className="size-3.5" aria-hidden="true" />Up to {room.maxPartySize} {room.maxPartySize === 1 ? "guest" : "guests"}</span>
            {room.beachView && <span className="inline-flex items-center gap-1.5"><Waves className="size-3.5" aria-hidden="true" />Beach view</span>}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-3 sm:justify-end sm:border-0 sm:pt-0">
        <p className="text-lg font-bold text-brand-dark">{formatInr(room.nightlyRatePaise)} <span className="text-xs font-medium text-stone-600">/ night</span></p>
        {canBook && <Link to={`/book/${room.id}`} aria-label={`Reserve ${room.name}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand px-3 py-2 text-sm font-bold text-white hover:bg-brand-dark">Reserve room <ArrowUpRight className="size-4" aria-hidden="true" /></Link>}
      </div>
    </li>
  );
}
