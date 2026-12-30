import { z } from "zod";

export const defaultHotelTimeZone = "Asia/Kolkata";
export const hotelTimeZone = z.string().trim().max(80).refine((timeZone) => {
  if (!timeZone || /^[+-]/.test(timeZone)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}, "Enter an IANA time zone such as Asia/Kolkata.");

export function hotelCalendarDate(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const value = (part: "year" | "month" | "day") => parts.find(({ type }) => type === part)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function isCheckInPast(checkIn: string, timeZone: string, now: Date) {
  return checkIn < hotelCalendarDate(now, timeZone);
}

// Compare calendar dates using UTC midnights so a clock change never changes the night count.
export function stayNights(checkIn: string, checkOut: string) {
  return (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86_400_000;
}
