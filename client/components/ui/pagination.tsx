import { Fragment } from "react";
import { Link } from "react-router-dom";
import type { To } from "react-router-dom";

const linkStyle = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg px-2.5 text-sm font-medium text-brand hover:bg-brand/10";

function shownPages(page: number, totalPages: number) {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  const nearby = [page - 1, page, page + 1].filter((number) => number > 1 && number < totalPages);
  return [1, ...nearby, totalPages];
}

// Adapted from the shadcn/ui pagination pattern to keep navigation in React Router.
export function Pagination({ page, totalPages, toPage, label }: {
  page: number;
  totalPages: number;
  toPage: (page: number) => To;
  label: string;
}) {
  if (totalPages < 2) return null;
  const pages = shownPages(page, totalPages);
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center justify-center gap-1">
        {page > 1 && <li><Link to={toPage(page - 1)} aria-label="Previous page" className={linkStyle}>Previous</Link></li>}
        {pages.map((number, index) => (
          <Fragment key={number}>
            {index > 0 && pages[index - 1] < number - 1 && <li aria-hidden="true" className="px-1 text-stone-500">…</li>}
            <li>
              <Link to={toPage(number)} aria-label={`Page ${number}`} aria-current={number === page ? "page" : undefined}
                className={number === page ? `${linkStyle} border border-brand/30 bg-brand/10` : linkStyle}>
                {number}
              </Link>
            </li>
          </Fragment>
        ))}
        {page < totalPages && <li><Link to={toPage(page + 1)} aria-label="Next page" className={linkStyle}>Next</Link></li>}
      </ul>
    </nav>
  );
}
