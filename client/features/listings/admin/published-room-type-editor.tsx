import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useFetcher } from "react-router-dom";
import { maxNightlyRatePaise, minRoomCapacity } from "../../../../shared/listings.ts";
import type { ListingDetail } from "../../../../shared/listings.ts";
import { Button, Input } from "../../../components/ui/index.ts";
import { paiseToRupees } from "../../../lib/stay-format.ts";
import type { manageListing } from "../listing.data.ts";

export function PublishedRoomTypeEditor({ roomType }: { roomType: ListingDetail["roomTypes"][number] }) {
  const update = useFetcher<typeof manageListing>();
  const [changes, setChanges] = useState<{ capacity?: string; nightlyRate?: string }>({});
  const saving = update.state !== "idle";
  const saved = !saving && update.data?.saved === true;
  const nightlyRate = paiseToRupees(roomType.nightlyRatePaise);

  useEffect(() => {
    if (saved) setChanges({});
  }, [saved]);

  function saveChanges(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData();
    form.set("intent", "room-type");
    form.set("roomTypeId", roomType.id);
    // Submit only changed fields so two admins can edit different values independently.
    if (changes.capacity !== undefined && Number(changes.capacity) !== roomType.capacity) form.set("capacity", changes.capacity);
    if (changes.nightlyRate !== undefined && Number(changes.nightlyRate) !== nightlyRate) form.set("nightlyRate", changes.nightlyRate);
    update.submit(form, { method: "post" });
  }

  return (
    <form onSubmit={saveChanges}>
      <fieldset disabled={saving} className="grid min-w-0 gap-3 rounded-xl border border-stone-200 p-4">
        <legend className="px-1 font-medium">{roomType.name}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id={`published-rate-${roomType.id}`} label="Nightly rate (₹)"
            type="number" min="0.01" max={paiseToRupees(maxNightlyRatePaise)} step="0.01" required
            value={changes.nightlyRate ?? nightlyRate}
            onChange={(event) => setChanges({ ...changes, nightlyRate: event.target.value })} />
          <Input id={`published-capacity-${roomType.id}`} label="Rooms of this type"
            type="number" min={minRoomCapacity} step="1" required
            value={changes.capacity ?? roomType.capacity}
            onChange={(event) => setChanges({ ...changes, capacity: event.target.value })} />
        </div>
        {!saving && update.data?.error && <p role="alert" className="text-sm text-red-800">{update.data.error}</p>}
        {saved && <p role="status" className="text-sm text-stone-600">Room Type updated.</p>}
        <div className="sm:w-40"><Button type="submit" disabled={saving}>Save changes</Button></div>
      </fieldset>
    </form>
  );
}
