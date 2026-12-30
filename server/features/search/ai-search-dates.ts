import { en } from "chrono-node";
import type { ParsedComponents } from "chrono-node";
import { stayDates } from "../../../shared/bookings.ts";

function calendarDate(part: ParsedComponents) {
  return [part.get("year"), part.get("month"), part.get("day")]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, "0")).join("-");
}

export function readSearchDates(prompt: string, now: Date) {
  const explicit = prompt.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (explicit.length === 0 && /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(prompt)) {
    return { dates: undefined, mentionsDates: true };
  }
  // The preview's destinations use Indian Standard Time. Keep the calendar date, not a UTC conversion.
  const written = explicit.length > 0 ? [] : en.casual.parse(prompt, { instant: now, timezone: 330 }, { forwardDate: true });
  const dateStrings = explicit.length > 0 ? explicit : written
    .flatMap(({ start, end }) => end ? [start, end] : [start])
    .filter((part) => part.isCertain("day")).map(calendarDate);
  const parsed = dateStrings.length === 2 ? stayDates.safeParse({ checkIn: dateStrings[0], checkOut: dateStrings[1] }) : undefined;
  return { dates: parsed?.success ? parsed.data : undefined, mentionsDates: dateStrings.length > 0 };
}
