import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import type { RouteObject } from "react-router-dom";
import { loadAdmin } from "../accounts/account.data.ts";
import { AdminListings } from "./admin/admin-listings-page.tsx";
import { createDraft, loadAdminListing, loadAdminListings, loadPublicListing, manageListing, submitListingReview } from "./listing.data.ts";
import { PublicListings } from "./pages/browse-page.tsx";
import { PublicListing } from "./pages/hotel-page.tsx";
import { loadHotelSearch } from "./search.data.ts";

function ListingRouteError() {
  const error = useRouteError();
  return (
    <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7">
      <h1 className="text-2xl font-semibold">{isRouteErrorResponse(error) && error.status === 404 ? "Hotel listing not found" : "Could not load hotel listings"}</h1>
      <Link to="/" className="mt-4 inline-block text-brand underline">Back to hotels</Link>
    </section>
  );
}

export const listingRoutes: RouteObject[] = [
  { index: true, loader: loadHotelSearch, element: <PublicListings />, errorElement: <ListingRouteError /> },
  { path: "hotels/:id", loader: loadPublicListing, action: submitListingReview, element: <PublicListing />, errorElement: <ListingRouteError /> },
  { path: "admin", loader: loadAdmin, errorElement: <ListingRouteError />, children: [
    { index: true, loader: loadAdminListings, action: createDraft, element: <AdminListings /> },
    {
      path: "listings/:id", loader: loadAdminListing, action: manageListing,
      lazy: async () => ({ Component: (await import("./admin/admin-listing-page.tsx")).AdminListing }),
    },
  ] },
];
