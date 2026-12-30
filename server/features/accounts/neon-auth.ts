import { handleAuthProxyRequest, handleAuthRequest, NEON_AUTH_SESSION_COOKIE_NAME, parseCookieValue } from "@neon/auth/server";
import type { Request } from "express";
import { z } from "zod";
import {
  accountPaths, resendCodePath, resetPasswordFields, resetRequestFields, signInFields, signUpFields,
  verificationCodeFields, verificationCodePath,
} from "../../../shared/account-forms.ts";
import type { Database } from "../../db/database.ts";
import type { AccountAuth } from "./account-auth.ts";
import { syncNeonAccount } from "./account.repository.ts";

const callbacks = z.object({ callbackURL: z.string().optional(), redirectTo: z.string().optional() });
const forms = new Map<string, z.ZodType<object>>([
  [accountPaths.signIn, signInFields.extend({ rememberMe: z.boolean().optional() })],
  [accountPaths.signUp, signUpFields.extend({ image: z.string().optional(), rememberMe: z.boolean().optional() })],
  [accountPaths.forgot, resetRequestFields],
  [accountPaths.reset, resetPasswordFields],
  [verificationCodePath, verificationCodeFields],
  [resendCodePath, resetRequestFields.extend({ type: z.literal("email-verification") })],
  ["/sign-out", z.object({})],
  ["/send-verification-email", resetRequestFields],
]);
const managedSession = z.object({
  session: z.object({ userId: z.string() }).nullable(),
  user: z.object({ id: z.string().min(1), name: z.string(), email: z.email(), emailVerified: z.boolean() }).nullable(),
}).nullable();

function trustedCallback(value: string, origin: string) {
  const parsed = URL.parse(value, origin);
  return parsed?.origin === origin && !parsed.username && !parsed.password ? parsed.href : null;
}

function authHeaders(request: Request, origin: string) {
  const headers = new Headers({ Origin: origin });
  const cookie = request.get("Cookie");
  if (cookie) headers.set("Cookie", cookie);
  return headers;
}

export function createNeonAccountAuth(db: Database, origin: string, config: { baseUrl: string; cookieSecret: string }): AccountAuth {
  return {
    verification: "code",
    async readAccount(request) {
      if (!parseCookieValue(request.get("Cookie") ?? "", NEON_AUTH_SESSION_COOKIE_NAME)) return;

      // Resolve protected requests against Neon so revoked sessions stop working immediately.
      const sessionRequest = new globalThis.Request(`${origin}/api/auth/get-session`, { headers: authHeaders(request, origin) });
      const response = await handleAuthRequest(config.baseUrl, sessionRequest, "get-session");
      if (response.status === 401) return;
      if (!response.ok) throw new Error("Neon Auth could not check the current session.");
      const session = managedSession.parse(await response.json());
      if (!session?.session || !session.user || session.session.userId !== session.user.id) return;
      const profile = await syncNeonAccount(db, session.user);
      return { ...profile, role: profile.emailVerified ? profile.role : "guest" };
    },
    async handleAuth(request, response) {
      response.set("Cache-Control", "no-store");
      const url = new URL(request.originalUrl, origin);
      const path = url.pathname.slice("/api/auth".length);
      const headers = authHeaders(request, origin);
      let body: string | undefined;

      if (request.method === "POST") {
        if (request.get("Origin") !== origin) {
          response.status(403).json({ message: "This request must come from Stay." });
          return;
        }
        const input = forms.get(path)?.safeParse(request.body ?? {});
        const redirects = callbacks.safeParse(request.body ?? {});
        if (!input?.success || !redirects.success) {
          response.status(400).json({ message: "Check your account details and try again." });
          return;
        }
        const target: Record<string, string> = {};
        for (const [key, value] of Object.entries(redirects.data)) {
          if (value === undefined) continue;
          const callback = trustedCallback(value, origin);
          if (!callback) {
            response.status(403).json({ message: "The account redirect must stay on Stay." });
            return;
          }
          target[key] = callback;
        }
        body = JSON.stringify({ ...input.data, ...target });
        headers.set("Content-Type", "application/json");
      } else {
        const callback = url.searchParams.get("callbackURL");
        if (callback !== null && !trustedCallback(callback, origin)) {
          response.status(403).json({ message: "The account redirect must stay on Stay." });
          return;
        }
      }

      const proxyRequest = new globalThis.Request(url, { method: request.method, headers, body });
      const result = await handleAuthProxyRequest({ ...config, request: proxyRequest, path: path.slice(1), sameSite: "lax" });
      for (const name of ["content-type", "location", "retry-after"]) {
        const value = result.headers.get(name);
        if (value) response.set(name, value);
      }
      for (const cookie of result.headers.getSetCookie()) response.append("Set-Cookie", cookie);
      response.status(result.status).send(Buffer.from(await result.arrayBuffer()));
    },
  };
}
