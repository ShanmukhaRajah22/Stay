import { ArrowUpRight, Compass } from "lucide-react";
import { Link } from "react-router-dom";

export function SiteFooter() {
  return (
    <footer className="overflow-hidden bg-brand-dark text-sand">
      <div className="mx-auto max-w-7xl px-5 pt-12 sm:px-8 sm:pt-16">
        <div className="grid gap-9 border-b border-white/20 pb-10 sm:grid-cols-[1.8fr_1fr_1fr]">
          <div>
            <Compass className="mb-3 size-6 text-sun" aria-hidden="true" />
            <p className="max-w-[18rem] font-display text-4xl leading-none">A good trip starts with a good stay.</p>
          </div>
          <nav aria-label="Explore Stay" className="grid content-start justify-items-start gap-3 text-sm">
            <p className="mb-1 text-xs font-bold tracking-[0.18em] text-sun uppercase">Explore</p>
            <Link to="/#hotel-filters" className="hover:underline">Find a hotel</Link>
            <Link to="/#destinations" className="hover:underline">Destinations</Link>
          </nav>
          <nav aria-label="Your trip" className="grid content-start justify-items-start gap-3 text-sm">
            <p className="mb-1 text-xs font-bold tracking-[0.18em] text-sun uppercase">Your trip</p>
            <Link to="/bookings" className="inline-flex items-center gap-1.5 hover:underline">Booking history <ArrowUpRight className="size-3.5" aria-hidden="true" /></Link>
            <Link to="/account" className="hover:underline">Profile</Link>
          </nav>
        </div>
        <div aria-hidden="true" className="mt-3 pb-[.11em] text-center font-display text-[clamp(9.5rem,27vw,24rem)] leading-[.89] tracking-[-.065em] text-sun">Stay<span className="text-sand">.</span></div>
        <p className="pb-5 text-xs text-sand/75">© {new Date().getFullYear()} Stay</p>
      </div>
    </footer>
  );
}
