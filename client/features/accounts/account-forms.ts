import { resetPasswordFields, resetRequestFields, signInFields, signUpFields } from "../../../shared/account-forms.ts";

export const accountForms = {
  signIn: { title: "Sign in", description: "Sign in to make bookings and manage your trips.", submit: "Sign in", pending: "Signing in…", schema: signInFields },
  signUp: { title: "Create your account", description: "Use your email to book hotels and keep your trips in one place.", submit: "Create account", pending: "Creating account…", schema: signUpFields },
  forgot: { title: "Forgot your password?", description: "Enter the email on your account to request a reset link.", submit: "Send reset link", pending: "Sending link…", schema: resetRequestFields },
  reset: { title: "Choose a new password", description: "You’ll use this password the next time you sign in.", submit: "Reset password", pending: "Resetting password…", schema: resetPasswordFields },
};
export type FormKind = keyof typeof accountForms;
export type FormResult = { error?: string; notice?: string };
