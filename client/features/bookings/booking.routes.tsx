import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import type { RouteObject } from "react-router-dom";
import { Card } from "../../components/ui/index.ts";
import { cancelBooking, confirmBooking, loadBooking, loadBookings, loadCheckout } from "./booking.data.ts";
import { BookingDetails } from "./pages/booking-details-page.tsx";
import { Checkout } from "./pages/checkout-page.tsx";
import { MyBookings } from "./pages/my-bookings-page.tsx";

const linkClass = "font-medium text-brand underline underline-offset-4";

function BookingRouteError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return <Card title={missing ? "Booking or room not found" : "Could not load this page"}>
    <Link to="/" className={linkClass}>Back to hotels</Link>
  </Card>;
}

export const bookingRoutes: RouteObject[] = [
  { path: "book/:roomTypeId", loader: loadCheckout, action: confirmBooking, element: <Checkout />, errorElement: <BookingRouteError /> },
  { path: "bookings", loader: loadBookings, element: <MyBookings />, errorElement: <BookingRouteError /> },
  { path: "bookings/:id", loader: loadBooking, action: cancelBooking, element: <BookingDetails />, errorElement: <BookingRouteError /> },
];
