import { lazy, Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Form, Link, redirect, useActionData, useLoaderData, useNavigate, useNavigation } from "react-router-dom";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router-dom";
import { z } from "zod";
import {
  amenities, createListingDraft, listingDetail, listingPhotoView, listingSummary, mapPin,
  maxPhotoBytes, maxRoomTypes, photosPerListing, photoTypes, saveListingDraft,
} from "../shared/listings.ts";
import type { ListingDetail, MapPin } from "../shared/listings.ts";
import { defaultHotelTimeZone, hotelTimeZone } from "../shared/stay-dates.ts";
import { apiErrorMessage, jsonRequest, apiRequest } from "./api.ts";
import { Button, Input } from "./ui.tsx";

const ListingMap = lazy(() => import("./listing-map.tsx"));
const adminApi = "/api/admin/listings";
const link = "font-medium text-brand underline underline-offset-4";
const panel = "rounded-2xl border border-stone-200 bg-white p-5 sm:p-6";
const secondaryButton = "cursor-pointer rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium hover:bg-sand disabled:cursor-not-allowed disabled:opacity-55";

export async function loadAdminListings() {
  return z.array(listingSummary).parse(await (await apiRequest(adminApi)).json());
}

export async function loadAdminListing({ params }: LoaderFunctionArgs) {
  return listingDetail.parse(await (await apiRequest(`${adminApi}/${encodeURIComponent(params.id ?? "")}`)).json());
}

export async function createDraft({ request }: ActionFunctionArgs) {
  const input = createListingDraft.safeParse(Object.fromEntries(await request.formData()));
  if (!input.success) return { error: input.error.issues[0].message };
  try {
    const response = await apiRequest(adminApi, jsonRequest("POST", input.data));
    const draft = z.object({ id: z.uuid() }).parse(await response.json());
    return redirect(`/admin/listings/${draft.id}`);
  } catch (error) {
    return { error: await apiErrorMessage(error) };
  }
}

export async function configureTimeZone({ params, request }: ActionFunctionArgs) {
  const input = hotelTimeZone.safeParse((await request.formData()).get("timeZone"));
  if (!input.success) return { error: input.error.issues[0].message };
  const id = encodeURIComponent(params.id ?? "");
  try {
    await apiRequest(`${adminApi}/${id}/time-zone`, jsonRequest("PATCH", { timeZone: input.data }));
    return redirect(`/admin/listings/${id}`);
  } catch (error) {
    return { error: await apiErrorMessage(error) };
  }
}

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

type RoomRow = { key: string; name: string; capacity: string; maxPartySize: string; nightlyRate: string; beachView: boolean };

function newRoom(): RoomRow {
  return { key: crypto.randomUUID(), name: "", capacity: "10", maxPartySize: "2", nightlyRate: "", beachView: false };
}

function PhotoPanel({ photos, disabled, onUpload, onRemove }: {
  photos: ListingDetail["photos"];
  disabled: boolean;
  onUpload: (files: File[]) => void;
  onRemove: (id: string) => void;
}) {
  return <section className={`${panel} mb-5`} aria-labelledby="photos-heading">
    <h2 id="photos-heading" className="text-xl font-semibold">Photos ({photos.length} of {photosPerListing})</h2>
    <ul className="mt-3 grid gap-3 sm:grid-cols-3">
      {photos.map((photo, index) => <li key={photo.id}>
        <img src={photo.url} alt={`Hotel photo ${index + 1}`} className="aspect-video w-full rounded-lg object-cover" />
        <button type="button" disabled={disabled} onClick={() => onRemove(photo.id)} className={`${secondaryButton} mt-2`}>Remove photo {index + 1}</button>
      </li>)}
    </ul>
    {photos.length < photosPerListing && <div className="mt-5 grid gap-2">
      <label className="text-sm font-medium" htmlFor="hotel-photos">Upload photos</label>
      <input id="hotel-photos" type="file" accept={photoTypes.join(",")} multiple disabled={disabled}
        onChange={(event) => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; onUpload(files); }}
        className="w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-sand file:px-3 file:py-2 file:font-medium" />
    </div>}
  </section>;
}

function RoomTypeEditor({ room, number, onChange, onRemove }: {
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

function DraftEditor({ listing }: { listing: ListingDetail }) {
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
    nightlyRate: String(room.nightlyRatePaise / 100), beachView: room.beachView,
  })));
  const [photos, setPhotos] = useState(listing.photos);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const path = `${adminApi}/${listing.id}`;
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
        nightlyRatePaise: Math.round(Number(room.nightlyRate) * 100), beachView: room.beachView,
      })),
    });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "Check the listing fields before saving.");
      return;
    }
    void performDraftRequest(async () => {
      await apiRequest(path, jsonRequest("PUT", input.data));
      if (publish) {
        await apiRequest(`${path}/publish`, { method: "POST" });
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
        const response = await apiRequest(`${path}/photos`, { method: "POST", headers: { "Content-Type": file.type }, body: file });
        const photo = listingPhotoView.parse(await response.json());
        setPhotos((current) => [...current, photo]);
      }
      setNotice("Photos saved.");
    });
  }

  function removePhoto(id: string) {
    void performDraftRequest(async () => {
      await apiRequest(`${path}/photos/${id}`, { method: "DELETE" });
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
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-brand-dark">{notice}</p>}
    </section>
  );
}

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
