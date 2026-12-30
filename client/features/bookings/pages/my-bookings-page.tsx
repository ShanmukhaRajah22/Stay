import { Link, useLoaderData } from "react-router-dom";
import { formatInr, formatStayDate } from "../../../lib/stay-format.ts";
import { loadBookings } from "../booking.data.ts";

const linkClass = "font-medium text-brand underline underline-offset-4";

export function MyBookings() {
  const bookings = useLoaderData<typeof loadBookings>();
  return <section className="w-full max-w-2xl" aria-labelledby="my-bookings-heading">
    <h1 className="mb-6 text-4xl font-semibold tracking-tight" id="my-bookings-heading">My bookings</h1>
    {bookings.length === 0 ? <p className="text-stone-600">You have no bookings. <Link to="/" className={linkClass}>Find a hotel</Link>.</p> : (
      <ul className="grid gap-3">{bookings.map((item) => <li key={item.id} className="rounded-xl border border-stone-200 bg-white p-5 hover:border-brand/60">
        <Link to={`/bookings/${item.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-sm">
          <div>
            <h2 className="font-semibold">{item.hotelName}</h2>
            <p className="text-sm text-stone-600">{item.roomTypeName} · {formatStayDate(item.checkIn)} – {formatStayDate(item.checkOut)}</p>
            {item.status === "cancelled" && <p className="mt-1 text-sm font-medium text-stone-600">Cancelled</p>}
          </div>
          <span className="font-medium text-brand">{formatInr(item.totalPaise)}</span>
        </Link>
        {item.canCancel && <Link to={`/bookings/${item.id}#cancel-booking`} className="mt-3 inline-block text-sm font-semibold text-red-800 underline underline-offset-4">Cancel booking</Link>}
      </li>)}</ul>
    )}
  </section>;
}
