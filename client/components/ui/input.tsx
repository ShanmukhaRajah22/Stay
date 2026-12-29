import type { ComponentProps } from "react";

export function Input({ id, label, ...props }: ComponentProps<"input"> & { id: string; label: string }) {
  return (
    <div className="grid gap-2">
      <label className="text-sm font-medium" htmlFor={id}>{label}</label>
      <input data-slot="input" id={id} className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base" {...props} />
    </div>
  );
}
