import type { ComponentProps, ReactNode } from "react";

export function Button({ children, ...props }: ComponentProps<"button">) {
  return <button data-slot="button" className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-65" {...props}>{children}</button>;
}

export function Input({ id, label, ...props }: ComponentProps<"input"> & { id: string; label: string }) {
  return (
    <div className="grid gap-2">
      <label className="text-sm font-medium" htmlFor={id}>{label}</label>
      <input data-slot="input" id={id} className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base" {...props} />
    </div>
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-9" aria-labelledby="page-title">
      <h1 id="page-title" className="mb-6 text-3xl font-semibold tracking-tight">{title}</h1>
      {children}
    </section>
  );
}
