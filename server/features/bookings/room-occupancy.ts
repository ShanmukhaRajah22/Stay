import type { BookingDates } from "./booking.repository.ts";

export function peakRoomOccupancy(stays: BookingDates[]) {
  const changesByDay = new Map<string, number>();
  for (const { checkIn, checkOut } of stays) {
    changesByDay.set(checkIn, (changesByDay.get(checkIn) ?? 0) + 1);
    changesByDay.set(checkOut, (changesByDay.get(checkOut) ?? 0) - 1);
  }

  // A room checking out can be booked again on the same calendar date.
  let occupied = 0;
  let peak = 0;
  for (const day of [...changesByDay.keys()].sort()) {
    occupied += changesByDay.get(day) ?? 0;
    peak = Math.max(peak, occupied);
  }
  return peak;
}

export function hasRoomForStay(dates: BookingDates, overlapping: BookingDates[], capacity: number) {
  return peakRoomOccupancy([...overlapping, dates]) <= capacity;
}
