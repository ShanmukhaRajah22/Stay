import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import { Card, FormMessage } from "../../../components/ui/index.ts";
import { formatStayDate } from "../../../lib/stay-format.ts";
import { cancelBooking, loadBooking } from "../booking.data.ts";
import { StayPriceRows } from "../components/stay-price-rows.tsx";

const linkClass = "font-medium text-brand underline underline-offset-4";

export function BookingDetails() {
  const booking = useLoaderData<typeof loadBooking>();
  const result = useActionData<typeof cancelBooking>();
  const pending = useNavigation().state !== "idle";
  const cancelled = booking.status === "cancelled";
  return <Card title={cancelled ? "Booking cancelled" : "Booking confirmed"}>
    <p className="text-lg font-semibold">{booking.hotelName}</p>
    <p className="mb-5 text-stone-600">{booking.roomTypeName} · {booking.partySize} {booking.partySize === 1 ? "guest" : "guests"}</p>
    <dl className="mb-6 grid gap-3 border-y border-stone-200 py-4 text-sm">
      <div className="flex justify-between gap-4"><dt>Check-in</dt><dd>{formatStayDate(booking.checkIn)}</dd></div>
      <div className="flex justify-between gap-4"><dt>Check-out</dt><dd>{formatStayDate(booking.checkOut)}</dd></div>
      <StayPriceRows nightlyRatePaise={booking.nightlyRatePaise} price={booking} totalLabel={cancelled ? "Original total" : "Total"} />
    </dl>
    {!cancelled && <p className="mb-5 text-sm text-stone-600">Pay the hotel separately.</p>}
    {result?.error && <FormMessage tone="error" className="mb-4">{result.error}</FormMessage>}
    {booking.canCancel && <Form id="cancel-booking" method="post" className="mb-5 grid gap-2">
      <p className="text-sm text-stone-600">You can cancel until the day before check-in at the hotel.</p>
      <button type="submit" disabled={pending} className="min-h-11 w-fit rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-65">
        {pending ? "Cancelling…" : "Cancel booking"}
      </button>
    </Form>}
    {!cancelled && !booking.canCancel && <p className="mb-5 text-sm text-stone-600">Cancellation is open until the day before check-in at the hotel.</p>}
    <div className="flex flex-wrap gap-4">
      <Link to="/bookings" className={linkClass}>My bookings</Link>
      {booking.reviewHotelId && <Link to={`/hotels/${booking.reviewHotelId}#reviews`} className={linkClass}>Review this hotel</Link>}
    </div>
  </Card>;
}
