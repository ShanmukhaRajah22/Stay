import type { RouteObject } from "react-router-dom";
import { accountAction, loadAccount, signOut, verifyAccountEmail } from "./account.data.ts";
import { AccountForm } from "./pages/account-form-page.tsx";
import { AccountPage } from "./pages/account-page.tsx";
import { VerifyEmailPage } from "./pages/verify-email-page.tsx";

export const accountRoutes: RouteObject[] = [
  { path: "sign-in", element: <AccountForm kind="signIn" />, action: accountAction("signIn") },
  { path: "sign-up", element: <AccountForm kind="signUp" />, action: accountAction("signUp") },
  { path: "forgot-password", element: <AccountForm kind="forgot" />, action: accountAction("forgot") },
  { path: "reset-password", element: <AccountForm kind="reset" />, action: accountAction("reset") },
  { path: "verify-email", element: <VerifyEmailPage />, action: verifyAccountEmail },
  { path: "account", element: <AccountPage />, loader: loadAccount, action: signOut },
];
