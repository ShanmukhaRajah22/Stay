import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import { Button, Input } from "../../../components/ui/index.ts";
import { configureTimeZone, loadAdminListing } from "../listing.data.ts";
import { DraftEditor } from "./draft-editor.tsx";
import { link, panel } from "./editor-styles.ts";

export function AdminListing() {
  const listing = useLoaderData<typeof loadAdminListing>();
  const timeZoneResult = useActionData<typeof configureTimeZone>();
  const submitting = useNavigation().state === "submitting";
  if (listing.status === "draft") return <DraftEditor key={listing.id} listing={listing} />;
  return <section className={`${panel} w-full max-w-lg`}>
    <Link className={`${link} text-sm`} to="/admin">All listings</Link>
    <h1 className="my-4 text-3xl font-semibold tracking-tight">{listing.name}</h1>
    <Link className={link} to={`/hotels/${listing.id}`}>View published listing</Link>
    {listing.timeZone === null && <Form method="post" className="mt-5 grid gap-4">
      <p className="text-sm text-stone-600">Set this hotel’s time zone to open it for bookings.</p>
      <Input id="published-time-zone" name="timeZone" label="Hotel time zone" placeholder="Asia/Kolkata" required maxLength={80} />
      {timeZoneResult?.error && <p role="alert" className="text-sm text-red-800">{timeZoneResult.error}</p>}
      <Button type="submit" disabled={submitting}>Save time zone</Button>
    </Form>}
  </section>;
}
