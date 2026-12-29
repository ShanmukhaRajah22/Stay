import type { ErrorRequestHandler, Request, RequestHandler, Response } from "express";
import { createBooking } from "../../../shared/bookings.ts";
import { HttpError } from "../../http/http-error.ts";
import { requireSameOrigin, uuidParam } from "../../http/request.ts";
import type { createBookingService } from "./booking.service.ts";

export type RequireAccount = (request: Request, response: Response) => Promise<{ id: string } | undefined>;

function bookingId(value: unknown) {
  return uuidParam(value, "Booking or Room Type not found.");
}

export function createBookingController(service: ReturnType<typeof createBookingService>, origin: string, requireAccount: RequireAccount) {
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
    response.status(result.created ? 201 : 200).json(result.booking);
  };

  const cancel: RequestHandler = async (request, response) => {
    const account = await requireAccount(request, response);
    if (!account) return;
    requireSameOrigin(request, origin);
    response.json(await service.cancel(account.id, bookingId(request.params.id)));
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
