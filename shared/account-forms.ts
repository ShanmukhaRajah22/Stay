import { z } from "zod";

export const accountLimits = { name: 100, email: 254, minPassword: 12, maxPassword: 128 } as const;
export const accountRoles = ["guest", "site-admin"] as const;
export const accountPaths = {
  signIn: "/sign-in/email",
  signUp: "/sign-up/email",
  forgot: "/request-password-reset",
  reset: "/reset-password",
} as const;

export const accountEmail = z.email({ error: "Enter a valid email address." }).max(accountLimits.email);
const newPassword = z.string().min(accountLimits.minPassword, `Use at least ${accountLimits.minPassword} characters.`).max(accountLimits.maxPassword);

export const signUpFields = z.object({
  name: z.string().max(accountLimits.name).trim().min(1, "Enter your name."),
  email: accountEmail,
  password: newPassword,
});
export const signInFields = z.object({ email: accountEmail, password: z.string().min(1).max(accountLimits.maxPassword) });
export const resetRequestFields = z.object({ email: accountEmail });
export const resetPasswordFields = z.object({ token: z.string().min(1).max(512), newPassword });
export const verificationCodeFields = z.object({ email: accountEmail, otp: z.string().regex(/^\d{6}$/, "Enter the six-digit code.") });
export const verificationCodePath = "/email-otp/verify-email";
export const resendCodePath = "/email-otp/send-verification-otp";
