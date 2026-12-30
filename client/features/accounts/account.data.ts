import { redirect } from "react-router-dom";
import type { ActionFunctionArgs } from "react-router-dom";
import { z } from "zod";
import {
  accountPaths, accountRoles, resendCodePath, resetRequestFields, verificationCodeFields, verificationCodePath,
} from "../../../shared/account-forms.ts";
import { accountReturnPath } from "../../app/return-path.ts";
import { accountForms } from "./account-forms.ts";
import type { FormKind, FormResult } from "./account-forms.ts";

async function sendAccountRequest(path: string, data: object) {
  return fetch(`/api/auth${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

async function usesVerificationCode() {
  const response = await fetch("/api/auth/config").catch(() => undefined);
  if (!response?.ok) return false;
  const config = z.object({ verification: z.enum(["link", "code"]) }).safeParse(await response.json());
  return config.success && config.data.verification === "code";
}

export function accountPage(path: string, next: string | null, flags: Record<string, string> = {}) {
  const query = new URLSearchParams(flags);
  if (next) query.set("next", next);
  return query.size > 0 ? `${path}?${query}` : path;
}

export function accountAction(kind: FormKind) {
  return async ({ request }: ActionFunctionArgs): Promise<FormResult | Response> => {
    const form = accountForms[kind];
    const result = form.schema.safeParse(Object.fromEntries(await request.formData()));
    if (!result.success) return { error: result.error.issues[0]?.message ?? "Check your details and try again." };
    const page = new URL(request.url);
    const next = accountReturnPath(page.searchParams.get("next"), page.origin);

    const data = {
      ...result.data,
      ...(kind === "signUp" || kind === "signIn" ? { callbackURL: accountPage("/sign-in", next, { verified: "1" }) } : {}),
      ...(kind === "forgot" ? { redirectTo: accountPage("/reset-password", next) } : {}),
    };
    const response = await sendAccountRequest(accountPaths[kind], data).catch(() => undefined);
    if (!response || response.status >= 500) return { error: "Stay is temporarily unavailable. Please try again shortly." };
    if (response.status === 429) return { error: "Too many attempts. Please try again shortly." };
    if (!response.ok) {
      if (kind === "signIn" && response.status === 403) {
        const failure = await response.json().catch(() => null);
        if (failure?.code === "EMAIL_NOT_VERIFIED" && await usesVerificationCode()) return redirect(accountPage("/verify-email", next));
        return { error: "Check your inbox for a verification link before signing in." };
      }
      if (kind === "signIn") return { error: "The email or password is incorrect." };
      if (kind === "reset") return { error: "This reset link is invalid or expired. Request a new one." };
      return { error: "Check your details or try again shortly." };
    }
    if (kind === "signUp") {
      if (await usesVerificationCode()) {
        const account = await response.json().catch(() => null);
        return redirect(typeof account?.token === "string" ? next ?? "/account" : accountPage("/verify-email", next));
      }
      return { notice: "Check your inbox for a link to verify your email." };
    }
    if (kind === "forgot") return { notice: "If an account exists for that email, you’ll receive a reset link." };
    return redirect(kind === "reset" ? accountPage("/sign-in", next, { reset: "1" }) : next ?? "/account");
  };
}

export async function verifyAccountEmail({ request }: ActionFunctionArgs): Promise<FormResult | Response> {
  const body = await request.formData();
  const email = body.get("email");
  const resend = body.get("intent") === "resend";
  const input = resend ? resetRequestFields.safeParse({ email }) : verificationCodeFields.safeParse({ email, otp: body.get("otp") });
  if (!input.success) return { error: input.error.issues[0].message };

  const path = resend ? resendCodePath : verificationCodePath;
  const data = resend ? { ...input.data, type: "email-verification" } : input.data;
  const response = await sendAccountRequest(path, data).catch(() => undefined);
  if (!response || response.status >= 500) return { error: "Email verification is temporarily unavailable. Try again shortly." };
  if (response.status === 429) return { error: "Too many attempts. Please try again shortly." };
  if (!response.ok) return { error: resend ? "Could not send a new code. Try again shortly." : "This code is invalid or expired. Request a new one." };
  if (resend) return { notice: "If the account needs verification, a new code is on its way." };

  const page = new URL(request.url);
  const next = accountReturnPath(page.searchParams.get("next"), page.origin);
  const verification = z.object({ token: z.string().min(1).nullable() }).safeParse(await response.json().catch(() => null));
  if (verification.success && verification.data.token) return redirect(next ?? "/account");
  return redirect(accountPage("/sign-in", next, { verified: "1" }));
}

const accountSchema = z.object({ name: z.string(), email: z.string(), role: z.enum(accountRoles) });

export async function loadAccount() {
  const response = await fetch("/api/session");
  if (response.status === 401) throw redirect("/sign-in");
  if (!response.ok) throw new Error("Could not load your account.");
  return accountSchema.parse(await response.json());
}

export async function loadAdmin() {
  const response = await fetch("/api/admin/access");
  if (response.status === 401) throw redirect("/sign-in");
  if (response.status === 403) throw redirect("/account");
  if (!response.ok) throw new Error("Could not check Site Admin access.");
  return null;
}


export async function signOut() {
  const response = await sendAccountRequest("/sign-out", {}).catch(() => undefined);
  return response?.ok ? redirect("/sign-in") : { error: "Could not sign out. Try again shortly." };
}
