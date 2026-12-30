import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import { Button, Input } from "../../../components/ui/index.ts";
import { loadAdminListing, manageListing } from "../listing.data.ts";
import { ArchiveListingDialog } from "./archive-listing-dialog.tsx";
import { DraftEditor } from "./draft-editor.tsx";
import { link, panel } from "./editor-styles.ts";
import { PublishedRoomTypeEditor } from "./published-room-type-editor.tsx";

export function AdminListing() {
  const listing = useLoaderData<typeof loadAdminListing>();
  const timeZoneResult = useActionData<typeof manageListing>();
  const submitting = useNavigation().state === "submitting";
  if (listing.status === "draft") return <DraftEditor key={listing.id} listing={listing} />;
  return <section className={`${panel} w-full max-w-2xl`}>
    <Link className={`${link} text-sm`} to="/admin">All listings</Link>
    <h1 className="my-4 text-3xl font-semibold tracking-tight">{listing.name}</h1>
    {listing.status === "archived" ? <div>
      <p className="font-medium">Archived</p>
      <p className="mt-1 text-sm text-stone-600">Guests can still access their existing bookings.</p>
    </div> : <>
      <Link className={link} to={`/hotels/${listing.id}`}>View published listing</Link>
      {listing.timeZone === null && <Form method="post" className="mt-5 grid gap-4">
        <input type="hidden" name="intent" value="time-zone" />
        <p className="text-sm text-stone-600">Set this hotel’s time zone to open it for bookings.</p>
        <Input id="published-time-zone" name="timeZone" label="Hotel time zone" placeholder="Asia/Kolkata" required maxLength={80} />
        {timeZoneResult?.error && <p role="alert" className="text-sm text-red-800">{timeZoneResult.error}</p>}
        <Button type="submit" disabled={submitting}>Save time zone</Button>
      </Form>}
      <div className="mt-6 grid gap-4">
        <h2 className="text-lg font-semibold">Room prices and capacity</h2>
        {listing.roomTypes.map((roomType) => <PublishedRoomTypeEditor key={roomType.id} roomType={roomType} />)}
      </div>
      <div className="mt-6 border-t border-stone-200 pt-5"><ArchiveListingDialog /></div>
    </>}
  </section>;
}
