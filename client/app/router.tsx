import { createBrowserRouter, Link } from "react-router-dom";
import { Card } from "../components/ui/index.ts";
import { accountRoutes } from "../features/accounts/account.routes.tsx";
import { bookingRoutes } from "../features/bookings/booking.routes.tsx";
import { listingRoutes } from "../features/listings/listing.routes.tsx";
import { Shell } from "./shell.tsx";

const linkClass = "font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand";

export const router = createBrowserRouter([{
  element: <Shell />,
  hydrateFallbackElement: <main className="mx-auto mt-12 max-w-6xl px-5 sm:px-8"><p role="status" className="text-stone-600">Loading Stay…</p></main>,
  errorElement: <main className="mx-auto mt-12 max-w-md px-5"><Card title="Something went wrong"><Link className={linkClass} to="/sign-in">Back to Stay</Link></Card></main>,
  children: [
    ...listingRoutes,
    ...bookingRoutes,
    ...accountRoutes,
    { path: "*", element: <Card title="Page not found"><Link className={linkClass} to="/sign-in">Back to Stay</Link></Card> },
  ],
}]);
