import type { ListingDetail } from "../../../../shared/listings.ts";

export function HotelGallery({ name, photos }: { name: string; photos: ListingDetail["photos"] }) {
  return (
    <div className="mt-7 grid gap-3 overflow-hidden rounded-2xl sm:grid-cols-3 sm:grid-rows-2">
      {photos.map((photo, position) => (
        <img key={photo.id} src={photo.url} alt={`${name}, photo ${position + 1}`}
          className={position === 0 ? "h-full min-h-48 w-full object-cover sm:col-span-2 sm:row-span-2" : "h-44 w-full object-cover"} />
      ))}
    </div>
  );
}
