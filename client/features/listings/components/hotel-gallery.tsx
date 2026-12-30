import type { ListingDetail } from "../../../../shared/listings.ts";

export function HotelGallery({ name, photos }: { name: string; photos: ListingDetail["photos"] }) {
  return (
    <div aria-label="Hotel photos" role="group" className="mt-7 grid grid-cols-2 gap-2 overflow-hidden rounded-[1.5rem] sm:gap-3 sm:rounded-[2rem] lg:h-[clamp(24rem,39vw,32rem)] lg:grid-cols-[2fr_1fr] lg:grid-rows-2">
      {photos.map((photo, position) => (
        <img key={photo.id} src={photo.url} alt={`${name}, photo ${position + 1}`}
          fetchPriority={position === 0 ? "high" : undefined}
          className={`w-full bg-linen object-cover lg:h-full ${position === 0 ? "col-span-2 aspect-[4/3] sm:aspect-[2/1] lg:col-span-1 lg:row-span-2 lg:aspect-auto" : "aspect-[3/2] sm:aspect-[2/1] lg:aspect-auto"}`} />
      ))}
    </div>
  );
}
