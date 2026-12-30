import type { EmailMessage } from "../../integrations/email.ts";
import type { AccountEmail } from "./auth.ts";

export function accountEmailMessage({ to, subject, link }: AccountEmail): EmailMessage {
  return {
    to, subject,
    text: `${subject}\n\n${link}\n\nIf you did not request this email, you can ignore it.`,
  };
}
