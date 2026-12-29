import type { ComponentProps } from "react";

export function Button({ children, ...props }: ComponentProps<"button">) {
  return <button data-slot="button" className="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-65" {...props}>{children}</button>;
}
