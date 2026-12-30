import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { Resend } from "resend";

export type EmailMessage = { to: string; subject: string; text: string; idempotencyKey?: string };
export type SendEmail = (message: EmailMessage) => Promise<void>;
export type EmailFailureReason = "timeout" | "rate-limited" | "unavailable" | "rejected" | "delivery-error";

export class EmailDeliveryError extends Error {
  readonly reason: EmailFailureReason;

  constructor(reason: EmailFailureReason) {
    super("Email delivery did not complete.");
    this.reason = reason;
  }
}

export function createEmailSender(apiKey?: string, from?: string): SendEmail {
  if (apiKey && from) {
    const resend = new Resend(apiKey);
    return async ({ to, subject, text, idempotencyKey }) => {
      const signal = AbortSignal.timeout(5000);
      const { error } = await resend.emails.send({ from, to, subject, text }, { idempotencyKey, signal });
      if (!error) return;
      if (signal.aborted) throw new EmailDeliveryError("timeout");
      if (error.statusCode === 429) throw new EmailDeliveryError("rate-limited");
      if (error.statusCode === null || error.statusCode >= 500) throw new EmailDeliveryError("unavailable");
      throw new EmailDeliveryError("rejected");
    };
  }

  // Keep email contents out of server logs. The local inbox is ignored by Git.
  return async ({ to, subject, text }) => {
    await mkdir(".local-mail", { recursive: true, mode: 0o700 });
    await writeFile(`.local-mail/${Date.now()}-${randomUUID()}.txt`, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
  };
}
