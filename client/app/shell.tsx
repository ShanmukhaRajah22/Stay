import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { SiteFooter } from "./site-footer.tsx";
import { SiteHeader } from "./site-header.tsx";

export function Shell() {
  const { pathname, hash, key } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, key]);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main-content" className="sr-only rounded-md bg-white p-3 focus:not-sr-only focus:absolute focus:z-20">Skip to content</a>
      <SiteHeader />
      <main id="main-content" className={`mx-auto flex w-full max-w-7xl flex-1 items-start justify-center px-4 sm:px-8 ${pathname === "/" ? "pt-4 sm:pt-6" : "pt-10 sm:pt-16"} pb-14`}>
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  );
}
