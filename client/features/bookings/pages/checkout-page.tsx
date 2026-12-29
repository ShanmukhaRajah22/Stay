import { useState } from "react";
import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import type { z } from "zod";
import { checkoutRoom, stayDates, stayPrice } from "../../../../shared/bookings.ts";
import { Button, Card, FormMessage, Input } from "../../../components/ui/index.ts";
import { confirmBooking, loadCheckout } from "../booking.data.ts";
import { StayPriceRows } from "../components/stay-price-rows.tsx";

const linkClass = "font-medium text-brand underline underline-offset-4";

function CheckoutForm({ room }: { room: z.infer<typeof checkoutRoom> }) {
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [checkoutId] = useState(() => crypto.randomUUID());
  const result = useActionData<typeof confirmBooking>();
  const pending = useNavigation().state !== "idle";
  const dates = stayDates.safeParse({ checkIn, checkOut });
  const price = dates.success ? stayPrice(checkIn, checkOut, room.nightlyRatePaise) : null;

  return <Card title="Reserve a room">
    <Link className={`${linkClass} text-sm`} to={`/hotels/${room.hotelId}`}>{room.hotelName}</Link>
    <p className="mb-5 mt-1 text-lg font-semibold">{room.roomTypeName}</p>
    {result?.error && <FormMessage tone="error" className="mb-4">{result.error}</FormMessage>}
    <Form method="post" className="grid gap-5">
      <input type="hidden" name="checkoutId" value={checkoutId} />
      <input type="hidden" name="nightlyRatePaise" value={room.nightlyRatePaise} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="check-in" label="Check-in" name="checkIn" type="date" min={room.today} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required />
        <Input id="check-out" label="Check-out" name="checkOut" type="date" min={checkIn || room.today} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required />
      </div>
      <Input id="party-size" label="Party size" name="partySize" type="number" min={1} max={room.maxPartySize} defaultValue={1} required />
      <dl className="grid gap-2 border-y border-stone-200 py-4 text-sm" aria-live="polite">
        <StayPriceRows nightlyRatePaise={room.nightlyRatePaise} price={price} />
      </dl>
      <p className="text-sm text-stone-600">Dates are local to the hotel. Pay the hotel separately.</p>
      <Button type="submit" disabled={pending || !price}>{pending ? "Confirming…" : "Confirm booking"}</Button>
    </Form>
  </Card>;
}

export function Checkout() {
  const room = useLoaderData<typeof loadCheckout>();
  return <CheckoutForm key={room.roomTypeId} room={room} />;
}
