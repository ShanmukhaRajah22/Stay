import type { ReactNode } from "react";

const colors = {
  error: "bg-red-50 text-red-900",
  success: "bg-green-50 text-brand-dark",
};

export function FormMessage({ tone, children, className = "" }: {
  tone: "error" | "success";
  children: ReactNode;
  className?: string;
}) {
  return <p role={tone === "error" ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${colors[tone]} ${className}`}>{children}</p>;
}
