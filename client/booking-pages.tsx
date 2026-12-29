import { useState } from "react";
import { Form, isRouteErrorResponse, Link, redirect, useActionData, useLoaderData, useNavigation, useRouteError } from "react-router-dom";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router-dom";
import { z } from "zod";
import { bookingDetail, bookingView, checkoutRoom, createBooking, stayDates, stayPrice } from "../shared/bookings.ts";
import { apiErrorMessage, apiRequest, jsonRequest } from "./api.ts";
import { formatInr, formatStayDate } from "./stay-format.ts";
import { Button, Card, Input } from "./ui.tsx";

const bookingsApi = "/api/bookings";
const linkClass = "font-medium text-brand underline underline-offset-4";
const idSchema = z.uuid();

export function bookingReturnPath(value: string | null, origin: string) {
  if (!value?.startsWith("/")) return null;
  try {
    const target = new URL(value, origin);
    if (target.origin !== origin) return null;
    const match = /^\/(?:book|bookings)\/([^/]+)$/.exec(target.pathname);
    if (target.pathname === "/bookings" || (match && idSchema.safeParse(match[1]).success)) {
      return target.pathname + target.search;
    }
  } catch {
    return null;
  }
  return null;
}

async function requireBookingSession(path: string, request: Request, options?: RequestInit) {
  try {
    return await apiRequest(path, options);
  } catch (error) {
    if (error instanceof Response && error.status === 401) {
      const url = new URL(request.url);
      const next = bookingReturnPath(url.pathname + url.search, url.origin);
      throw redirect(next ? `/sign-in?${new URLSearchParams({ next })}` : "/sign-in");
    }
    throw error;
  }
}

async function bookingActionError(error: unknown) {
  if (error instanceof Response && error.status === 302) throw error;
  return { error: await apiErrorMessage(error) };
}

export async function loadCheckout({ params, request }: LoaderFunctionArgs) {
  const response = await requireBookingSession(`${bookingsApi}/checkout/${encodeURIComponent(params.roomTypeId ?? "")}`, request);
  return checkoutRoom.parse(await response.json());
}

export async function confirmBooking({ params, request }: ActionFunctionArgs) {
  const form = await request.formData();
  const input = createBooking.safeParse({
    checkoutId: form.get("checkoutId"), roomTypeId: params.roomTypeId,
    checkIn: form.get("checkIn"), checkOut: form.get("checkOut"),
    partySize: Number(form.get("partySize")), expectedNightlyRatePaise: Number(form.get("nightlyRatePaise")),
  });
  if (!input.success) return { error: input.error.issues[0].message };
  try {
    const response = await requireBookingSession(bookingsApi, request, jsonRequest("POST", input.data));
    const created = bookingView.parse(await response.json());
    return redirect(`/bookings/${created.id}`);
  } catch (error) {
    return bookingActionError(error);
  }
}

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
    {result?.error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">{result.error}</p>}
    <Form method="post" className="grid gap-5">
      <input type="hidden" name="checkoutId" value={checkoutId} />
      <input type="hidden" name="nightlyRatePaise" value={room.nightlyRatePaise} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input id="check-in" label="Check-in" name="checkIn" type="date" min={room.today} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} required />
        <Input id="check-out" label="Check-out" name="checkOut" type="date" min={checkIn || room.today} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} required />
      </div>
      <Input id="party-size" label="Party size" name="partySize" type="number" min={1} max={room.maxPartySize} defaultValue={1} required />
      <dl className="grid gap-2 border-y border-stone-200 py-4 text-sm" aria-live="polite">
        <div className="flex justify-between gap-4"><dt>Nightly rate</dt><dd>{formatInr(room.nightlyRatePaise)}</dd></div>
        <div className="flex justify-between gap-4 font-semibold"><dt>{price ? `Total · ${price.nights} ${price.nights === 1 ? "night" : "nights"}` : "Total"}</dt>
          <dd>{price ? formatInr(price.totalPaise) : "Select dates"}</dd>
        </div>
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

export async function loadBookings({ request }: LoaderFunctionArgs) {
  return z.array(bookingView).parse(await (await requireBookingSession(bookingsApi, request)).json());
}

export async function loadBooking({ params, request }: LoaderFunctionArgs) {
  const response = await requireBookingSession(`${bookingsApi}/${encodeURIComponent(params.id ?? "")}`, request);
  return bookingDetail.parse(await response.json());
}

export async function cancelBooking({ params, request }: ActionFunctionArgs) {
  const id = encodeURIComponent(params.id ?? "");
  try {
    await requireBookingSession(`${bookingsApi}/${id}/cancel`, request, { method: "POST" });
    return redirect(`/bookings/${id}`);
  } catch (error) {
    return bookingActionError(error);
  }
}

export function MyBookings() {
  const bookings = useLoaderData<typeof loadBookings>();
  return <section className="w-full max-w-2xl" aria-labelledby="my-bookings-heading">
    <h1 className="mb-6 text-4xl font-semibold tracking-tight" id="my-bookings-heading">My bookings</h1>
    {bookings.length === 0 ? <p className="text-stone-600">You have no bookings. <Link to="/" className={linkClass}>Find a hotel</Link>.</p> : (
      <ul className="grid gap-3">{bookings.map((item) => <li key={item.id}>
        <Link to={`/bookings/${item.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-5 hover:border-brand/60">
          <div>
            <h2 className="font-semibold">{item.hotelName}</h2>
            <p className="text-sm text-stone-600">{item.roomTypeName} · {formatStayDate(item.checkIn)} – {formatStayDate(item.checkOut)}</p>
            {item.status === "cancelled" && <p className="mt-1 text-sm font-medium text-stone-600">Cancelled</p>}
          </div>
          <span className="font-medium text-brand">{formatInr(item.totalPaise)}</span>
        </Link>
      </li>)}</ul>
    )}
  </section>;
}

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
      <div className="flex justify-between gap-4"><dt>Nightly rate</dt><dd>{formatInr(booking.nightlyRatePaise)}</dd></div>
      <div className="flex justify-between gap-4 font-semibold"><dt>{cancelled ? "Original total" : "Total"} · {booking.nights} {booking.nights === 1 ? "night" : "nights"}</dt><dd>{formatInr(booking.totalPaise)}</dd></div>
    </dl>
    {!cancelled && <p className="mb-5 text-sm text-stone-600">Pay the hotel separately.</p>}
    {result?.error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">{result.error}</p>}
    {booking.canCancel && <Form method="post" className="mb-5 grid gap-2">
      <p className="text-sm text-stone-600">You can cancel until the day before check-in at the hotel.</p>
      <button type="submit" disabled={pending} className="min-h-11 w-fit rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-65">
        {pending ? "Cancelling…" : "Cancel booking"}
      </button>
    </Form>}
    <Link to="/bookings" className={linkClass}>My bookings</Link>
  </Card>;
}

export function BookingRouteError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return <Card title={missing ? "Booking or room not found" : "Could not load this page"}>
    <Link to="/" className={linkClass}>Back to hotels</Link>
  </Card>;
}
