import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import { Button, Input } from "../../../components/ui/index.ts";
import { createDraft, loadAdminListings } from "../listing.data.ts";
import { panel } from "./editor-styles.ts";

export function AdminListings() {
  const listings = useLoaderData<typeof loadAdminListings>();
  const result = useActionData<typeof createDraft>();
  const submitting = useNavigation().state === "submitting";
  return (
    <section className="w-full max-w-3xl" aria-labelledby="admin-heading">
      <h1 id="admin-heading" className="mb-7 text-4xl font-semibold tracking-tight">Manage hotel listings</h1>
      <Form method="post" className={`${panel} grid gap-4`}>
        <Input id="new-hotel-name" name="name" label="New hotel name" maxLength={120} required />
        {result?.error && <p role="alert" className="text-sm text-red-800">{result.error}</p>}
        <div className="sm:w-40"><Button type="submit" disabled={submitting}>Create draft</Button></div>
      </Form>
      <ul className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-white">
        {listings.map((listing) => <li key={listing.id}>
          <Link to={`/admin/listings/${listing.id}`} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-stone-50">
            <span className="font-medium">{listing.name}</span>
            <span className="text-sm capitalize text-stone-600">{listing.status}</span>
          </Link>
        </li>)}
      </ul>
      {listings.length === 0 && <p className="mt-5 text-stone-600">Create a draft to start your first Hotel Listing.</p>}
    </section>
  );
}
