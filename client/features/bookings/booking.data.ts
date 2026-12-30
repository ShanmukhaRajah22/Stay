import { redirect } from "react-router-dom";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router-dom";
import { z } from "zod";
import { bookingDetail, bookingHistoryItem, bookingView, checkoutRoom, createBooking } from "../../../shared/bookings.ts";
import { accountReturnPath } from "../../app/return-path.ts";
import { apiErrorMessage, apiRequest, jsonRequest } from "../../lib/api.ts";

const bookingsApi = "/api/bookings";

async function requireBookingSession(path: string, request: Request, options?: RequestInit) {
  try {
    return await apiRequest(path, options);
  } catch (error) {
    if (error instanceof Response && error.status === 401) {
      const url = new URL(request.url);
      const next = accountReturnPath(url.pathname + url.search, url.origin);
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

export async function loadBookings({ request }: LoaderFunctionArgs) {
  return z.array(bookingHistoryItem).parse(await (await requireBookingSession(bookingsApi, request)).json());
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
