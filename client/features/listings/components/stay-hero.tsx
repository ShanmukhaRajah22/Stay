import { ArrowDown, MapPin } from "lucide-react";

export function StayHero() {
  return (
    <section aria-labelledby="hotel-heading" className="relative isolate min-h-[23rem] overflow-hidden rounded-[1.75rem] bg-brand-dark text-white sm:min-h-[27rem] sm:rounded-[2.25rem]">
      <img src="/images/stay/hero.webp" alt="" fetchPriority="high" className="absolute inset-0 -z-20 size-full object-cover object-[center_57%]" />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#102b23]/95 via-[#102b23]/68 to-[#102b23]/10" />
      <div className="max-w-[39rem] px-6 pt-10 pb-18 sm:px-12 sm:pt-13 lg:px-16">
        <p className="mb-4 inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-[0.18em] text-sun uppercase"><MapPin className="size-3.5" aria-hidden="true" /> Stays across India</p>
        <h1 id="hotel-heading" className="font-display text-[clamp(3.5rem,7vw,6.4rem)] leading-[.91] tracking-[-.025em]">
          Find a hotel<br /><em className="text-sun">worth the trip.</em>
        </h1>
        <p className="mt-5 max-w-[23rem] text-sm leading-relaxed text-white/90 sm:text-base">From palm-lined coastlines to quiet city courtyards, find a stay that feels like you.</p>
        <a href="#hotel-filters" className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-full border border-white/60 px-4 text-sm font-bold hover:bg-white/15">
          Explore stays <ArrowDown className="size-4" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
