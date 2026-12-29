import { resetPasswordFields, resetRequestFields, signInFields, signUpFields } from "../../../shared/account-forms.ts";

export const accountForms = {
  signIn: { title: "Sign in", submit: "Sign in", pending: "Signing in…", schema: signInFields },
  signUp: { title: "Create your account", submit: "Create account", pending: "Creating account…", schema: signUpFields },
  forgot: { title: "Forgot your password?", submit: "Send reset link", pending: "Sending link…", schema: resetRequestFields },
  reset: { title: "Choose a new password", submit: "Reset password", pending: "Resetting password…", schema: resetPasswordFields },
};
export type FormKind = keyof typeof accountForms;
export type FormResult = { error?: string; notice?: string };
