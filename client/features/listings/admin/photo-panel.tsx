import { photosPerListing, photoTypes } from "../../../../shared/listings.ts";
import type { ListingDetail } from "../../../../shared/listings.ts";
import { panel, secondaryButton } from "./editor-styles.ts";

export function PhotoPanel({ photos, disabled, onUpload, onRemove }: {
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
