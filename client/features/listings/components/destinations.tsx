import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router-dom";

const destinations = [
  { city: "Panjim", region: "Goa", photo: "palms" },
  { city: "Kochi", region: "Kerala", photo: "terrace" },
  { city: "Jaipur", region: "Rajasthan", photo: "courtyard" },
  { city: "Puducherry", region: "Coromandel Coast", photo: "retreat" },
];

export function Destinations() {
  return (
    <section id="destinations" aria-labelledby="destinations-title" className="mt-16 scroll-mt-4 border-t border-stone-300/70 pt-10 sm:mt-20">
      <h2 id="destinations-title" className="font-display text-5xl leading-none sm:text-6xl">Pick a destination</h2>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {destinations.map(({ city, region, photo }) => (
          <li key={city}>
            <Link to={{ pathname: "/", search: new URLSearchParams({ location: city }).toString(), hash: "#stays" }}
              className="group relative isolate flex aspect-[5/4] items-end overflow-hidden rounded-2xl bg-brand-dark p-3 text-white sm:p-4">
              <img alt="" src={`/images/stay/${photo}.webp`} loading="lazy" className="absolute inset-0 -z-20 size-full object-cover transition duration-500 group-hover:scale-105 motion-reduce:transform-none" />
              <span className="absolute inset-0 -z-10 bg-linear-to-t from-black/80 via-black/15 to-transparent" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-white/80">{region}</p>
                <h3 className="font-display text-[clamp(1.6rem,3vw,2.6rem)] leading-none">{city}</h3>
              </div>
              <ArrowUpRight aria-hidden="true" className="mb-0.5 size-5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
