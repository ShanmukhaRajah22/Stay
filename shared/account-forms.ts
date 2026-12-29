import { z } from "zod";

export const accountEmail = z.email({ error: "Enter a valid email address." }).max(254);
const newPassword = z.string().min(12, "Use at least 12 characters.").max(128);

export const signUpFields = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100),
  email: accountEmail,
  password: newPassword,
});
export const signInFields = z.object({ email: accountEmail, password: z.string().min(1).max(128) });
export const resetRequestFields = z.object({ email: accountEmail });
export const resetPasswordFields = z.object({ token: z.string().min(1).max(512), newPassword });
