import { Form, Link, useActionData, useNavigation, useSearchParams } from "react-router-dom";
import { Button, Card, FormMessage, Input } from "../../../components/ui/index.ts";
import { accountReturnPath } from "../../../app/return-path.ts";
import { accountPage } from "../account.data.ts";
import type { FormResult } from "../account-forms.ts";

export function VerifyEmailPage() {
  const feedback = useActionData<FormResult>();
  const [params] = useSearchParams();
  const pending = useNavigation().state === "submitting";
  const next = accountReturnPath(params.get("next"), window.location.origin);

  return (
    <Card title="Verify your email">
      <p className="mb-5 text-sm text-stone-600">Enter the six-digit code sent to your email address.</p>
      <Form method="post" className="grid gap-4">
        <Input id="verify-email" label="Email" name="email" type="email" autoComplete="email" required />
        <Input id="verification-code" label="Verification code" name="otp" autoComplete="one-time-code" inputMode="numeric" maxLength={6} pattern="[0-9]{6}" required />
        {feedback?.error && <FormMessage tone="error">{feedback.error}</FormMessage>}
        {feedback?.notice && <FormMessage tone="success">{feedback.notice}</FormMessage>}
        <Button type="submit" disabled={pending}>{pending ? "Please wait…" : "Verify email"}</Button>
        <button className="justify-self-start text-sm font-medium text-brand underline underline-offset-4" type="submit" name="intent" value="resend" disabled={pending} formNoValidate>
          Send a new code
        </button>
      </Form>
      <Link className="mt-5 inline-block text-sm text-brand underline underline-offset-4" to={accountPage("/sign-in", next)}>Back to sign in</Link>
    </Card>
  );
}
