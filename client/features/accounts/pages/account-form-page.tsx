import { Form, Link, useActionData, useNavigation, useSearchParams } from "react-router-dom";
import { accountLimits } from "../../../../shared/account-forms.ts";
import { accountReturnPath } from "../../../app/return-path.ts";
import { Button, Card, FormMessage, Input } from "../../../components/ui/index.ts";
import { accountForms } from "../account-forms.ts";
import type { FormKind, FormResult } from "../account-forms.ts";
import { accountPage } from "../account.data.ts";

const linkClass = "font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand";

export function AccountForm({ kind }: { kind: FormKind }) {
  const form = accountForms[kind];
  const result = useActionData<FormResult>();
  const [params] = useSearchParams();
  const next = accountReturnPath(params.get("next"), window.location.origin);
  const sending = useNavigation().state === "submitting";
  const token = params.get("token");
  const notice = result?.notice ?? (kind === "signIn" && !result?.error ? (
    params.has("reset") ? "Your password was reset. Sign in with your new password." :
    params.has("error") ? "This verification link is invalid or expired. Try signing in to request another." :
    params.has("verified") ? "Your email is verified. You can sign in now." : null
  ) : null);

  return (
    <Card title={form.title}>
      {notice && <FormMessage tone="success" className="mb-5">{notice}</FormMessage>}
      {result?.error && <FormMessage tone="error" className="mb-5">{result.error}</FormMessage>}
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
