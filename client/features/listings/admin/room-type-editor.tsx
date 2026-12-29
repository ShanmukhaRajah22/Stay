import { Input } from "../../../components/ui/index.ts";
import { secondaryButton } from "./editor-styles.ts";

export type RoomRow = { key: string; name: string; capacity: string; maxPartySize: string; nightlyRate: string; beachView: boolean };

export function RoomTypeEditor({ room, number, onChange, onRemove }: {
  room: RoomRow;
  number: number;
  onChange: (changes: Partial<RoomRow>) => void;
  onRemove: () => void;
}) {
  return <fieldset className="grid min-w-0 gap-3 rounded-xl border border-stone-200 p-4">
    <legend className="px-1 font-medium">Room Type {number}</legend>
    <div className="grid gap-3 sm:grid-cols-2">
      <Input id={`room-name-${room.key}`} label="Room Type name" value={room.name} onChange={(event) => onChange({ name: event.target.value })} maxLength={80} required />
      <Input id={`room-rate-${room.key}`} label="Nightly rate (₹)" type="number" min="0.01" step="0.01" value={room.nightlyRate} onChange={(event) => onChange({ nightlyRate: event.target.value })} required />
      <Input id={`room-capacity-${room.key}`} label="Rooms of this type" type="number" min="1" value={room.capacity} onChange={(event) => onChange({ capacity: event.target.value })} required />
      <Input id={`room-party-${room.key}`} label="Maximum party size" type="number" min="1" value={room.maxPartySize} onChange={(event) => onChange({ maxPartySize: event.target.value })} required />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={room.beachView} onChange={(event) => onChange({ beachView: event.target.checked })} />Beach view</label>
      <button type="button" className={secondaryButton} onClick={onRemove}>Remove Room Type {number}</button>
    </div>
  </fieldset>;
}
