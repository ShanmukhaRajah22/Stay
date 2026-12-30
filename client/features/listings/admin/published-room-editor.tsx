import type { FormEvent } from "react";
import { useFetcher } from "react-router-dom";
import { maxNightlyRatePaise, minRoomCapacity } from "../../../../shared/listings.ts";
import type { ListingDetail } from "../../../../shared/listings.ts";
import { Button, Input } from "../../../components/ui/index.ts";
import type { manageListing } from "../listing.data.ts";

export function PublishedRoomEditor({ room }: { room: ListingDetail["roomTypes"][number] }) {
  const update = useFetcher<typeof manageListing>();
  const saving = update.state !== "idle";
  const nightlyRate = room.nightlyRatePaise / 100;

  function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    // Submit only changed fields so two admins can edit different values independently.
    if (Number(form.get("capacity")) === room.capacity) form.delete("capacity");
    if (Number(form.get("nightlyRate")) === nightlyRate) form.delete("nightlyRate");
    update.submit(form, { method: "post" });
  }

  return (
    <form onSubmit={saveChanges}>
      <input type="hidden" name="intent" value="room" />
      <input type="hidden" name="roomId" value={room.id} />
      <fieldset disabled={saving} className="grid min-w-0 gap-3 rounded-xl border border-stone-200 p-4">
        <legend className="px-1 font-medium">{room.name}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input key={`rate-${room.nightlyRatePaise}`} id={`published-rate-${room.id}`} name="nightlyRate" label="Nightly rate (₹)"
            type="number" min="0.01" max={maxNightlyRatePaise / 100} step="0.01" defaultValue={nightlyRate} required />
          <Input key={`capacity-${room.capacity}`} id={`published-capacity-${room.id}`} name="capacity" label="Rooms of this type"
            type="number" min={minRoomCapacity} step="1" defaultValue={room.capacity} required />
        </div>
        {!saving && update.data?.error && <p role="alert" className="text-sm text-red-800">{update.data.error}</p>}
        {!saving && update.data?.saved && <p role="status" className="text-sm text-stone-600">Room Type updated.</p>}
        <div className="sm:w-40"><Button type="submit" disabled={saving}>Save changes</Button></div>
      </fieldset>
    </form>
  );
}
