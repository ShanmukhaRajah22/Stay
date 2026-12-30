import { z } from "zod";

const idSchema = z.uuid();

export function accountReturnPath(value: string | null, origin: string) {
  if (!value?.startsWith("/")) return null;
  try {
    const target = new URL(value, origin);
    if (target.origin !== origin) return null;
    const match = /^\/(?:book|bookings)\/([^/]+)$/.exec(target.pathname);
    if (target.pathname === "/bookings" || (match && idSchema.safeParse(match[1]).success)) {
      return target.pathname + target.search;
    }
    const hotel = /^\/hotels\/([^/]+)$/.exec(target.pathname);
    if (hotel && idSchema.safeParse(hotel[1]).success && target.hash === "#reviews") {
      return target.pathname + target.hash;
    }
  } catch {
    return null;
  }
  return null;
}
