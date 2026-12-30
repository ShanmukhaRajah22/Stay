import { ArrowUpRight, Compass } from "lucide-react";
import { Link, NavLink } from "react-router-dom";

export function SiteHeader() {
  return (
    <header className="border-b border-stone-200/80 bg-sand">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-8">
        <Link to="/" aria-label="Stay home" className="inline-flex items-center gap-2.5 text-brand-dark">
          <span className="grid size-9 place-items-center rounded-full bg-brand-dark text-sun"><Compass className="size-5" aria-hidden="true" /></span>
          <span className="-mt-0.5 font-display text-[39px] leading-none tracking-tight">Stay.</span>
        </Link>
        <nav aria-label="Main navigation" className="flex items-center gap-4 text-sm font-semibold sm:gap-8">
          <NavLink to="/" end className={({ isActive }) => isActive ? "text-brand underline decoration-brand/30 decoration-2 underline-offset-8" : "text-stone-700 hover:text-brand"}>Explore</NavLink>
          <Link to="/#destinations" className="hidden text-stone-700 hover:text-brand sm:inline">Destinations</Link>
        </nav>
        <Link to="/account" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-brand/25 px-3.5 text-sm font-bold text-brand-dark hover:bg-linen sm:px-4">
          Account <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
    </header>
  );
}
