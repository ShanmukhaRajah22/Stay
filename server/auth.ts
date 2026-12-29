import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import type { ZodType } from "zod";
import { resetPasswordFields, resetRequestFields, signInFields, signUpFields } from "../shared/account-forms.ts";
import type { Database } from "./database.ts";
import * as schema from "./schema.ts";

export type AccountEmail = { to: string; subject: string; link: string };

type AuthOptions = {
  db: Database;
  origin: string;
  authSecret: string;
  sendEmail: (email: AccountEmail) => Promise<void>;
  localAuthLimits?: boolean;
};

const authForms = new Map<string, ZodType>([
  ["/sign-up/email", signUpFields],
  ["/sign-in/email", signInFields],
  ["/request-password-reset", resetRequestFields],
  ["/reset-password", resetPasswordFields],
]);

export function createAuth({ db, origin, authSecret, sendEmail, localAuthLimits = false }: AuthOptions) {
  function deliverAccountEmail(email: AccountEmail) {
    // A mail provider round trip would reveal whether the address has an account.
    void sendEmail(email).catch(() => console.error("Account email delivery failed."));
  }

  return betterAuth({
    appName: "Stay",
    baseURL: origin,
    secret: authSecret,
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    user: {
      additionalFields: {
        role: { type: ["guest", "site-admin"], required: false, defaultValue: "guest", input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: 12,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        deliverAccountEmail({ to: user.email, subject: "Reset your Stay password", link: url });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      sendVerificationEmail: async ({ user, url }) => {
        deliverAccountEmail({ to: user.email, subject: "Verify your Stay email", link: url });
      },
    },
    rateLimit: { enabled: localAuthLimits },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        const form = authForms.get(context.path);
        const result = form?.safeParse(context.body);
        if (result && !result.success) {
          throw new APIError("BAD_REQUEST", { message: result.error.issues[0]?.message ?? "Check your account details." });
        }
      }),
    },
    logger: { disabled: true },
  });
}
