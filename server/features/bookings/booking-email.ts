import type { BookingView } from "../../../shared/bookings.ts";
import type { EmailMessage } from "../../integrations/email.ts";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export function bookingEmailMessage(booking: BookingView, to: string, origin: string): EmailMessage {
  const confirmed = booking.status === "confirmed";
  const subject = confirmed ? "Your Stay booking is confirmed" : "Your Stay booking was cancelled";
  const link = new URL(`/bookings/${booking.id}`, origin).href;
  return {
    to, subject, idempotencyKey: `booking-${booking.status}/${booking.id}`,
    text: [
      subject, "", `Hotel: ${booking.hotelName}`, `Room Type: ${booking.roomTypeName}`,
      `Check-in: ${booking.checkIn}`, `Check-out: ${booking.checkOut}`,
      ...(confirmed ? [`Booking total: ${rupees.format(booking.totalPaise / 100)}`, "Payment is arranged with the hotel."] : []),
      "", `View your booking: ${link}`,
    ].join("\n"),
  };
}
