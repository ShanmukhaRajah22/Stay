import { createBrowserRouter, Form, Link, Outlet, redirect, useActionData, useLoaderData, useNavigation, useSearchParams } from "react-router-dom";
import type { ActionFunctionArgs } from "react-router-dom";
import { z } from "zod";
import { accountLimits, accountPaths, accountRoles, resetPasswordFields, resetRequestFields, signInFields, signUpFields } from "../shared/account-forms.ts";
import { Button, Card, Input } from "./ui.tsx";
import { AdminListing, AdminListings, configureTimeZone, createDraft, loadAdminListing, loadAdminListings } from "./admin-listings.tsx";
import { ListingRouteError, loadPublicListing, loadPublicListings, PublicListing, PublicListings } from "./public-listings.tsx";
import {
  BookingDetails, BookingRouteError, bookingReturnPath, cancelBooking, Checkout, confirmBooking,
  loadBooking, loadBookings, loadCheckout, MyBookings,
} from "./booking-pages.tsx";

const forms = {
  signIn: { title: "Sign in", submit: "Sign in", pending: "Signing in…", schema: signInFields },
  signUp: { title: "Create your account", submit: "Create account", pending: "Creating account…", schema: signUpFields },
  forgot: { title: "Forgot your password?", submit: "Send reset link", pending: "Sending link…", schema: resetRequestFields },
  reset: { title: "Choose a new password", submit: "Reset password", pending: "Resetting password…", schema: resetPasswordFields },
};
type FormKind = keyof typeof forms;
type FormResult = { error?: string; notice?: string };
const linkClass = "font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand";

async function sendAccountRequest(path: string, data: object) {
  return fetch(`/api/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

function accountPage(path: string, next: string | null, flags: Record<string, string> = {}) {
  const query = new URLSearchParams(flags);
  if (next) query.set("next", next);
  return query.size > 0 ? `${path}?${query}` : path;
}

function accountAction(kind: FormKind) {
  return async ({ request }: ActionFunctionArgs): Promise<FormResult | Response> => {
    const form = forms[kind];
    const result = form.schema.safeParse(Object.fromEntries(await request.formData()));
    if (!result.success) return { error: result.error.issues[0]?.message ?? "Check your details and try again." };
    const page = new URL(request.url);
    const next = bookingReturnPath(page.searchParams.get("next"), page.origin);

    const data = {
      ...result.data,
      ...(kind === "signUp" || kind === "signIn" ? { callbackURL: accountPage("/sign-in", next, { verified: "1" }) } : {}),
      ...(kind === "forgot" ? { redirectTo: accountPage("/reset-password", next) } : {}),
    };
    const response = await sendAccountRequest(accountPaths[kind], data).catch(() => undefined);
    if (!response || response.status >= 500) return { error: "Stay is temporarily unavailable. Please try again shortly." };
    if (response.status === 429) return { error: "Too many attempts. Please try again shortly." };
    if (!response.ok) {
      if (kind === "signIn" && response.status === 403) return { error: "Check your inbox for a verification link before signing in." };
      if (kind === "signIn") return { error: "The email or password is incorrect." };
      if (kind === "reset") return { error: "This reset link is invalid or expired. Request a new one." };
      return { error: "Check your details or try again shortly." };
    }
    if (kind === "signUp") return { notice: "Check your inbox for a link to verify your email." };
    if (kind === "forgot") return { notice: "If an account exists for that email, you’ll receive a reset link." };
    return redirect(kind === "reset" ? accountPage("/sign-in", next, { reset: "1" }) : next ?? "/account");
  };
}

function AccountForm({ kind }: { kind: FormKind }) {
  const form = forms[kind];
  const result = useActionData<FormResult>();
  const [params] = useSearchParams();
  const next = bookingReturnPath(params.get("next"), window.location.origin);
  const sending = useNavigation().state === "submitting";
  const token = params.get("token");
  const notice = result?.notice ?? (kind === "signIn" && !result?.error ? (
    params.has("reset") ? "Your password was reset. Sign in with your new password." :
    params.has("error") ? "This verification link is invalid or expired. Try signing in to request another." :
    params.has("verified") ? "Your email is verified. You can sign in now." : null
  ) : null);

  return (
    <Card title={form.title}>
      {notice && <p role="status" className="mb-5 rounded-lg bg-green-50 p-3 text-sm text-brand-dark">{notice}</p>}
      {result?.error && <p role="alert" className="mb-5 rounded-lg bg-red-50 p-3 text-sm text-red-900">{result.error}</p>}
      {kind === "reset" && !token ? (
        <p className="text-sm">This reset link is invalid or expired. <Link className={linkClass} to={accountPage("/forgot-password", next)}>Request a new link</Link>.</p>
      ) : !result?.notice && (
        <Form method="post" className="grid gap-5">
          {kind === "signUp" && <Input id="name" label="Name" name="name" autoComplete="name" maxLength={accountLimits.name} required />}
          {kind !== "reset" && <Input id="email" label="Email" name="email" type="email" autoComplete="email" maxLength={accountLimits.email} required />}
          {kind === "reset" && <input type="hidden" name="token" value={token ?? ""} />}
          {kind !== "forgot" && (
            <Input id="password" label={kind === "reset" ? "New password" : "Password"} name={kind === "reset" ? "newPassword" : "password"} type="password" autoComplete={kind === "signIn" ? "current-password" : "new-password"} minLength={kind === "signIn" ? undefined : accountLimits.minPassword} maxLength={accountLimits.maxPassword} required />
          )}
          {(kind === "signUp" || kind === "reset") && <p className="-mt-3 text-sm text-stone-600">Use at least {accountLimits.minPassword} characters.</p>}
          {kind === "signIn" && <Link className={`${linkClass} justify-self-end text-sm`} to={accountPage("/forgot-password", next)}>Forgot your password?</Link>}
          <Button type="submit" disabled={sending}>{sending ? form.pending : form.submit}</Button>
        </Form>
      )}
      <p className="mt-6 text-sm text-stone-600">
        {kind === "signIn" ? <>New to Stay? <Link className={linkClass} to={accountPage("/sign-up", next)}>Create an account</Link></> : <Link className={linkClass} to={accountPage("/sign-in", next)}>Back to sign in</Link>}
      </p>
    </Card>
  );
}

const accountSchema = z.object({ name: z.string(), email: z.string(), role: z.enum(accountRoles) });

async function loadAccount() {
  const response = await fetch("/api/session");
  if (response.status === 401) throw redirect("/sign-in");
  if (!response.ok) throw new Error("Could not load your account.");
  return accountSchema.parse(await response.json());
}

async function loadAdmin() {
  const response = await fetch("/api/admin/access");
  if (response.status === 401) throw redirect("/sign-in");
  if (response.status === 403) throw redirect("/account");
  if (!response.ok) throw new Error("Could not check Site Admin access.");
  return null;
}

function Account() {
  const { name, email, role } = useLoaderData<typeof loadAccount>();
  const result = useActionData<FormResult>();
  const sending = useNavigation().state === "submitting";
  return (
    <Card title="Your account">
      <p className="font-medium">{name}</p>
      <p className="mb-5 break-all text-sm text-stone-600">{email}</p>
      <Link className={`${linkClass} mb-5 block text-sm`} to="/bookings">My bookings</Link>
      {role === "site-admin" && <Link className={`${linkClass} mb-5 block text-sm`} to="/admin">Site Admin</Link>}
      {result?.error && <p role="alert" className="mb-4 text-sm text-red-900">{result.error}</p>}
      <Form method="post"><Button type="submit" disabled={sending}>Sign out</Button></Form>
    </Card>
  );
}

function Shell() {
  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex items-center justify-between gap-4 py-6">
        <Link to="/" className="inline-flex text-2xl font-bold tracking-tight text-brand">Stay</Link>
        <Link to="/account" className="text-sm font-medium text-brand hover:underline">Account</Link>
      </header>
      <main className="flex flex-1 items-start justify-center pb-14 pt-10 sm:pt-16"><Outlet /></main>
    </div>
  );
}

export const router = createBrowserRouter([{
  element: <Shell />,
  errorElement: <main className="mx-auto mt-12 max-w-md px-5"><Card title="Something went wrong"><Link className={linkClass} to="/sign-in">Back to Stay</Link></Card></main>,
  children: [
    { index: true, loader: loadPublicListings, element: <PublicListings />, errorElement: <ListingRouteError /> },
    { path: "hotels/:id", loader: loadPublicListing, element: <PublicListing />, errorElement: <ListingRouteError /> },
    { path: "book/:roomTypeId", loader: loadCheckout, action: confirmBooking, element: <Checkout />, errorElement: <BookingRouteError /> },
    { path: "bookings", loader: loadBookings, element: <MyBookings />, errorElement: <BookingRouteError /> },
    { path: "bookings/:id", loader: loadBooking, action: cancelBooking, element: <BookingDetails />, errorElement: <BookingRouteError /> },
    { path: "sign-in", element: <AccountForm kind="signIn" />, action: accountAction("signIn") },
    { path: "sign-up", element: <AccountForm kind="signUp" />, action: accountAction("signUp") },
    { path: "forgot-password", element: <AccountForm kind="forgot" />, action: accountAction("forgot") },
    { path: "reset-password", element: <AccountForm kind="reset" />, action: accountAction("reset") },
    { path: "account", element: <Account />, loader: loadAccount, action: async () => {
      const response = await sendAccountRequest("/sign-out", {}).catch(() => undefined);
      return response?.ok ? redirect("/sign-in") : { error: "Could not sign out. Try again shortly." };
    } },
    { path: "admin", loader: loadAdmin, errorElement: <ListingRouteError />, children: [
      { index: true, loader: loadAdminListings, action: createDraft, element: <AdminListings /> },
      { path: "listings/:id", loader: loadAdminListing, action: configureTimeZone, element: <AdminListing /> },
    ] },
    { path: "*", element: <Card title="Page not found"><Link className={linkClass} to="/sign-in">Back to Stay</Link></Card> },
  ],
}]);
