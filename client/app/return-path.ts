import { z } from "zod";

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
