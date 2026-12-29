import type { Request } from "express";
import { z } from "zod";
import { HttpError } from "./http-error.ts";

const uuid = z.uuid();

export function uuidParam(value: unknown, notFoundMessage: string) {
  const result = uuid.safeParse(value);
  if (!result.success) throw new HttpError(404, notFoundMessage);
  return result.data;
}

export function requireSameOrigin(request: Request, origin: string) {
  if (request.get("Origin") !== origin) throw new HttpError(403, "This request must come from Stay.");
}
