import type { ErrorRequestHandler, Request, RequestHandler, Response } from "express";
import { createBooking } from "../../../shared/bookings.ts";
import type { BookingView } from "../../../shared/bookings.ts";
import { HttpError } from "../../http/http-error.ts";
import type { RecordRequestFailure } from "../../http/request-diagnostics.ts";
import { requireSameOrigin, uuidParam } from "../../http/request.ts";
import { EmailDeliveryError } from "../../integrations/email.ts";
import type { SendEmail } from "../../integrations/email.ts";
import { bookingEmailMessage } from "./booking-email.ts";
import type { createBookingService } from "./booking.service.ts";

export type RequireAccount = (request: Request, response: Response) => Promise<{ id: string; email: string } | undefined>;

function bookingId(value: unknown) {
  return uuidParam(value, "Booking or Room Type not found.");
}

export function createBookingController(
  service: ReturnType<typeof createBookingService>,
  { origin, requireAccount, sendEmail, recordFailure }: {
    origin: string; requireAccount: RequireAccount; sendEmail?: SendEmail; recordFailure: RecordRequestFailure;
  },
) {
  async function sendNotice(booking: BookingView, recipient: string, request: Request, response: Response) {
    try {
      await sendEmail?.(bookingEmailMessage(booking, recipient, origin));
    } catch (error) {
      const reason = error instanceof EmailDeliveryError ? error.reason : "delivery-error";
      recordFailure(request, response, { event: "booking.email.failed", bookingStatus: booking.status, reason });
    }
  }

  const checkout: RequestHandler = async (request, response) => {
    if (!await requireAccount(request, response)) return;
    response.json(await service.checkoutRoom(bookingId(request.params.roomTypeId)));
  };

  const reserve: RequestHandler = async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    requireSameOrigin(request, origin);
    const input = createBooking.safeParse(request.body);
    if (!input.success) throw new HttpError(422, input.error.issues[0].message);

    const result = await service.reserve(account.id, input.data);
    if (result.created) await sendNotice(result.booking, account.email, request, response);
    response.status(result.created ? 201 : 200).json(result.booking);
  };

  const cancel: RequestHandler = async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    requireSameOrigin(request, origin);
    const result = await service.cancel(account.id, bookingId(request.params.id));
    if (result.changed) await sendNotice(result.booking, account.email, request, response);
    response.json(result.booking);
  };

  const list: RequestHandler = async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    response.json(await service.list(account.id));
  };

  const detail: RequestHandler = async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    response.json(await service.detail(account.id, bookingId(request.params.id)));
  };

  return { checkout, reserve, cancel, list, detail };
}

export const handleBookingError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ message: error.message });
    return;
  }
  if (typeof error === "object" && error !== null && "type" in error) {
    if (error.type === "entity.parse.failed") {
      response.status(400).json({ message: "The Booking request is not valid JSON." });
      return;
    }
    if (error.type === "entity.too.large") {
      response.status(413).json({ message: "The Booking request is too large." });
      return;
    }
  }
  next(error);
};
