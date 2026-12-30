import { ArrowUpRight, CalendarDays, LogOut, Settings } from "lucide-react";
import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import { FormMessage } from "../../../components/ui/index.ts";
import type { FormResult } from "../account-forms.ts";
import { loadAccount } from "../account.data.ts";

const accountLinks = [
  { to: "/bookings", label: "My bookings", description: "View and manage your reservations.", icon: CalendarDays },
  { to: "/admin", label: "Site Admin", description: "Create and manage hotel listings.", icon: Settings },
];

export function AccountPage() {
  const { name, email, role } = useLoaderData<typeof loadAccount>();
  const result = useActionData<FormResult>();
  const sending = useNavigation().state === "submitting";
  const initial = Array.from(name.trim())[0]?.toUpperCase();
  const links = role === "site-admin" ? accountLinks : accountLinks.slice(0, 1);

  return (
    <section aria-labelledby="account-title" className="grid w-full max-w-3xl gap-5">
      <div className="rounded-[1.75rem] border border-brand/15 bg-linen bg-linear-to-br from-[#f6f5ed] to-[#e5ebdf] p-5 sm:p-8">
        <h1 id="account-title" className="font-display text-5xl leading-none text-brand-dark sm:text-6xl">Your account</h1>
        <div className="mt-5 grid gap-4 border-t border-brand/15 pt-5 sm:mt-7 sm:flex sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-dark font-display text-3xl text-sun sm:size-14">{initial}</span>
            <div className="min-w-0">
              <p className="font-bold wrap-anywhere text-brand-dark sm:text-lg">{name}</p>
              <p className="text-sm wrap-anywhere text-stone-700">{email}</p>
            </div>
          </div>
          <Form method="post" className="shrink-0">
            <button type="submit" disabled={sending} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-brand/25 bg-white/70 px-3.5 text-sm font-bold text-brand-dark transition hover:bg-white disabled:opacity-60">
              <LogOut className="size-4" aria-hidden="true" />{sending ? "Signing out…" : "Sign out"}
            </button>
          </Form>
        </div>
        {result?.error && <FormMessage tone="error" className="mt-4">{result.error}</FormMessage>}
      </div>
      <nav aria-label="Account links" className="grid gap-3">
        {links.map(({ to, label, description, icon: Icon }) => (
          <Link key={to} to={to} className="group flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-brand-dark transition hover:border-brand/40 hover:shadow-sm sm:gap-4 sm:p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-linen"><Icon className="size-5" aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold group-hover:underline group-hover:underline-offset-4">{label}</span>
              <span className="mt-0.5 block text-sm text-stone-600">{description}</span>
            </span>
            <ArrowUpRight className="size-4 shrink-0" aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </section>
  );
}
