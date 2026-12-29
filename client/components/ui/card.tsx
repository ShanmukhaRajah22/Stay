import { useId } from "react";
import type { ReactNode } from "react";

export function Card({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId();
  return (
    <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-9" aria-labelledby={titleId}>
      <h1 id={titleId} className="mb-6 text-3xl font-semibold tracking-tight">{title}</h1>
      {children}
    </section>
  );
}
