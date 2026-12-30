import { lazy, Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { amenities, mapPin, maxPhotoBytes, maxRoomTypes, photosPerListing, photoTypes, saveListingDraft } from "../../../../shared/listings.ts";
import type { ListingDetail, MapPin } from "../../../../shared/listings.ts";
import { defaultHotelTimeZone } from "../../../../shared/stay-dates.ts";
import { Button, FormMessage, Input } from "../../../components/ui/index.ts";
import { apiErrorMessage } from "../../../lib/api.ts";
import { paiseToRupees, rupeesToPaise } from "../../../lib/stay-format.ts";
import { publishDraft, removeDraftPhoto, saveDraftDetails, uploadDraftPhoto } from "../listing.data.ts";
import { link, panel, secondaryButton } from "./editor-styles.ts";
import { PhotoPanel } from "./photo-panel.tsx";
import { RoomTypeEditor } from "./room-type-editor.tsx";
import type { RoomRow } from "./room-type-editor.tsx";

const ListingMap = lazy(() => import("../components/listing-map.tsx"));

function newRoom(): RoomRow {
  return { key: crypto.randomUUID(), name: "", capacity: "10", maxPartySize: "2", nightlyRate: "", beachView: false };
}

export function DraftEditor({ listing }: { listing: ListingDetail }) {
  const navigate = useNavigate();
  const [name, setName] = useState(listing.name);
  const [city, setCity] = useState(listing.city);
  const [address, setAddress] = useState(listing.address);
  const [timeZone, setTimeZone] = useState(listing.timeZone ?? defaultHotelTimeZone);
  const [latitude, setLatitude] = useState(listing.pin?.latitude.toString() ?? "");
  const [longitude, setLongitude] = useState(listing.pin?.longitude.toString() ?? "");
  const [selectedAmenities, setAmenities] = useState(listing.amenities);
  const [rooms, setRooms] = useState<RoomRow[]>(() => listing.roomTypes.map((room) => ({
    key: room.id, name: room.name, capacity: String(room.capacity), maxPartySize: String(room.maxPartySize),
    nightlyRate: String(paiseToRupees(room.nightlyRatePaise)), beachView: room.beachView,
  })));
  const [photos, setPhotos] = useState(listing.photos);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const hasAnyCoordinate = latitude.trim() !== "" || longitude.trim() !== "";
  const coordinates = latitude.trim() && longitude.trim()
    ? mapPin.safeParse({ latitude: Number(latitude), longitude: Number(longitude) })
    : undefined;
  const pin = coordinates?.success ? coordinates.data : null;

  function pickPin(next: MapPin) {
    setLatitude(String(next.latitude));
    setLongitude(String(next.longitude));
  }

  function updateRoom(key: string, changes: Partial<RoomRow>) {
    setRooms((current) => current.map((room) => room.key === key ? { ...room, ...changes } : room));
  }

  async function performDraftRequest(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try { await task(); } catch (failure) { setError(await apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const publish = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "publish";
    if (hasAnyCoordinate && !pin) {
      setError("Enter both a valid latitude and longitude, or select a pin on the map.");
      return;
    }
    const input = saveListingDraft.safeParse({
      name, city, address, timeZone, pin, amenities: selectedAmenities,
      roomTypes: rooms.map((room) => ({
        name: room.name, capacity: Number(room.capacity), maxPartySize: Number(room.maxPartySize),
        nightlyRatePaise: rupeesToPaise(Number(room.nightlyRate)), beachView: room.beachView,
      })),
    });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check the listing fields before saving.");
      return;
    }
    void performDraftRequest(async () => {
      await saveDraftDetails(listing.id, input.data);
      if (publish) {
        await publishDraft(listing.id);
        await navigate(`/hotels/${listing.id}`);
      } else {
        setNotice("Draft saved.");
      }
    });
  }

  function upload(files: File[]) {
    if (files.length === 0) return;
    if (files.length + photos.length > photosPerListing) {
      setError("Choose only enough photos to fill the three photo slots.");
      return;
    }
    if (files.some((file) => file.size > maxPhotoBytes || !photoTypes.some((type) => file.type === type))) {
      setError("Choose JPEG, PNG, or WebP photos up to 5 MB each.");
      return;
    }
    void performDraftRequest(async () => {
      for (const file of files) {
        const photo = await uploadDraftPhoto(listing.id, file);
        setPhotos((current) => [...current, photo]);
      }
      setNotice("Photos saved.");
    });
  }

  function removePhoto(id: string) {
    void performDraftRequest(async () => {
      await removeDraftPhoto(listing.id, id);
      setPhotos((current) => current.filter((photo) => photo.id !== id));
      setNotice("Photo removed.");
    });
  }

  return (
    <section className="w-full max-w-4xl" aria-labelledby="draft-heading">
      <Link to="/admin" className={`${link} text-sm`}>All listings</Link>
      <h1 id="draft-heading" className="mb-6 mt-3 text-4xl font-semibold tracking-tight">Edit Hotel Listing</h1>
      <PhotoPanel photos={photos} disabled={busy} onUpload={upload} onRemove={removePhoto} />
      <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-5">
          <section className={`${panel} grid gap-4`} aria-labelledby="details-heading">
            <h2 id="details-heading" className="text-xl font-semibold">Hotel details</h2>
            <Input id="hotel-name" label="Name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required />
            <Input id="hotel-city" label="City (optional)" value={city} onChange={(event) => setCity(event.target.value)} maxLength={100} />
            <Input id="hotel-address" label="Address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={300} />
            <Input id="hotel-time-zone" label="Hotel time zone" value={timeZone} onChange={(event) => setTimeZone(event.target.value)} maxLength={80} required aria-describedby="hotel-time-zone-help" />
            <p id="hotel-time-zone-help" className="-mt-2 text-sm text-stone-600">Use an IANA time zone such as Asia/Kolkata. This sets the hotel’s check-in calendar.</p>
            <p className="text-sm text-stone-600">Click the hotel’s location on the map, or enter its coordinates.</p>
            <Suspense fallback={<p>Loading map…</p>}><ListingMap pin={pin} onPick={pickPin} /></Suspense>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input id="hotel-latitude" label="Latitude" type="number" min={-90} max={90} step="any" value={latitude} onChange={(event) => setLatitude(event.target.value)} />
              <Input id="hotel-longitude" label="Longitude" type="number" min={-180} max={180} step="any" value={longitude} onChange={(event) => setLongitude(event.target.value)} />
            </div>
            <fieldset>
              <legend className="mb-2 font-medium">Amenities</legend>
              <div className="flex flex-wrap gap-3">
                {(Object.keys(amenities) as (keyof typeof amenities)[]).map((amenity) => <label key={amenity} className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm">
                  <input type="checkbox" checked={selectedAmenities.includes(amenity)}
                    onChange={(event) => setAmenities(event.target.checked ? [...selectedAmenities, amenity] : selectedAmenities.filter((item) => item !== amenity))} />
                  {amenities[amenity]}
                </label>)}
              </div>
            </fieldset>
          </section>
          <section className={`${panel} grid gap-4`} aria-labelledby="room-types-heading">
            <h2 id="room-types-heading" className="text-xl font-semibold">Room Types</h2>
            <p className="text-sm text-stone-600">To publish, add two to four Room Types with at least ten rooms in each.</p>
            {rooms.map((room, index) => <RoomTypeEditor key={room.key} room={room} number={index + 1}
              onChange={(changes) => updateRoom(room.key, changes)}
              onRemove={() => setRooms((current) => current.filter((item) => item.key !== room.key))} />)}
            <button type="button" className={`${secondaryButton} justify-self-start`} disabled={rooms.length >= maxRoomTypes} onClick={() => setRooms((current) => [...current, newRoom()])}>Add Room Type</button>
          </section>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" value="save" className={secondaryButton}>Save draft</button>
            <div className="w-36"><Button type="submit" value="publish">Publish listing</Button></div>
          </div>
        </fieldset>
      </form>
      {busy && <p role="status" className="mt-4 text-sm text-stone-600">Saving changes…</p>}
      {error && <FormMessage tone="error" className="mt-4">{error}</FormMessage>}
      {notice && <FormMessage tone="success" className="mt-4">{notice}</FormMessage>}
    </section>
  );
}
