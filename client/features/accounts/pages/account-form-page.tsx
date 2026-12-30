import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Form, Link, useActionData, useNavigation, useSearchParams } from "react-router-dom";
import { accountLimits } from "../../../../shared/account-forms.ts";
import { accountReturnPath } from "../../../app/return-path.ts";
import { Button, FormMessage, Input } from "../../../components/ui/index.ts";
import { accountForms } from "../account-forms.ts";
import type { FormKind, FormResult } from "../account-forms.ts";
import { accountPage } from "../account.data.ts";

const linkClass = "font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand";

function PasswordField({ kind }: { kind: Exclude<FormKind, "forgot"> }) {
  const [visible, setVisible] = useState(false);
  const newPassword = kind !== "signIn";
  return (
    <div className="grid gap-2">
      <label htmlFor="password" className="text-sm font-medium">{kind === "reset" ? "New password" : "Password"}</label>
      <div className="relative">
        <input id="password" name={kind === "reset" ? "newPassword" : "password"} type={visible ? "text" : "password"}
          autoComplete={newPassword ? "new-password" : "current-password"} minLength={newPassword ? accountLimits.minPassword : undefined}
          maxLength={accountLimits.maxPassword} aria-describedby={newPassword ? "password-help" : undefined} required
          className="min-h-11 w-full rounded-lg border border-stone-300 bg-white py-2 pr-12 pl-3 text-base" />
        <button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}
          className="absolute inset-y-0 right-0 grid min-w-11 cursor-pointer place-items-center rounded-r-lg text-stone-600 hover:bg-linen hover:text-brand focus-visible:outline-offset-0">
          {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
        </button>
      </div>
      {newPassword && <p id="password-help" className="text-xs text-stone-600">Use at least {accountLimits.minPassword} characters.</p>}
    </div>
  );
}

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
    <section aria-labelledby="account-form-title" className="grid w-full max-w-5xl overflow-hidden rounded-[1.75rem] border border-stone-200 bg-white shadow-[0_24px_60px_-50px_#163a2e] md:min-h-[30rem] md:grid-cols-2 md:rounded-[2rem]">
      <div className="relative h-28 overflow-hidden bg-linen min-[400px]:h-36 md:col-start-2 md:row-start-1 md:my-3 md:mr-3 md:h-auto md:rounded-[1.4rem]">
        <img src="/images/stay/terrace.webp" alt="" width={900} height={620} className="absolute inset-0 size-full object-cover object-[59%_55%]" />
      </div>
      <div className="mx-auto w-full max-w-[29rem] self-center px-5 py-7 sm:px-10 sm:py-10 md:col-start-1 md:row-start-1 lg:px-9">
        <h1 id="account-form-title" className="font-display text-4xl leading-none text-brand-dark sm:text-6xl">{form.title}</h1>
        <p className="mt-3 mb-6 text-sm leading-relaxed text-stone-600">{form.description}</p>
        {notice && <FormMessage tone="success" className="mb-5">{notice}</FormMessage>}
        {result?.error && <FormMessage tone="error" className="mb-5">{result.error}</FormMessage>}
        {kind === "reset" && !token ? (
          <p className="text-sm">This reset link is invalid or expired. <Link className={linkClass} to={accountPage("/forgot-password", next)}>Request a new link</Link>.</p>
        ) : !result?.notice && (
          <Form method="post" className="grid gap-4">
            {kind === "signUp" && <Input id="name" label="Name" name="name" autoComplete="name" maxLength={accountLimits.name} required />}
            {kind !== "reset" && <Input id="email" label="Email" name="email" type="email" autoComplete="email" maxLength={accountLimits.email} required />}
            {kind === "reset" && <input type="hidden" name="token" value={token ?? ""} />}
            {kind !== "forgot" && <PasswordField key={kind} kind={kind} />}
            {kind === "signIn" && <Link className={`${linkClass} justify-self-end text-sm`} to={accountPage("/forgot-password", next)}>Forgot your password?</Link>}
            <Button type="submit" disabled={sending}>{sending ? form.pending : form.submit} {!sending && <ArrowRight className="ml-2 size-4" aria-hidden="true" />}</Button>
          </Form>
        )}
        <p className="mt-6 border-t border-stone-200 pt-4 text-sm text-stone-600">
          {kind === "signIn" ? <>New to Stay? <Link className={linkClass} to={accountPage("/sign-up", next)}>Create an account</Link></> : <Link className={linkClass} to={accountPage("/sign-in", next)}>Back to sign in</Link>}
        </p>
      </div>
    </section>
  );
}
