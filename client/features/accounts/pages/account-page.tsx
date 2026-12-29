import { Form, Link, useActionData, useLoaderData, useNavigation } from "react-router-dom";
import { Button, Card } from "../../../components/ui/index.ts";
import type { FormResult } from "../account-forms.ts";
import { loadAccount } from "../account.data.ts";

const linkClass = "font-medium text-brand underline decoration-brand/30 underline-offset-4 hover:decoration-brand";

export function AccountPage() {
  const { name, email, role } = useLoaderData<typeof loadAccount>();
  const result = useActionData<FormResult>();
  const sending = useNavigation().state === "submitting";
  return (
    <Card title="Your account">
      <p className="font-medium">{name}</p>
      <p className="mb-5 break-all text-sm text-stone-600">{email}</p>
      <Link className={`${linkClass} mb-5 block text-sm`} to="/bookings">My bookings</Link>
      {role === "site-admin" && <Link className={`${linkClass} mb-5 block text-sm`} to="/admin">Site Admin</Link>}
      {result?.error && <p role="alert" className="mb-4 text-sm text-red-900">{result.error}</p>}
      <Form method="post"><Button type="submit" disabled={sending}>Sign out</Button></Form>
    </Card>
  );
}
