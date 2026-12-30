import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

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
    return async ({ to, subject, text, idempotencyKey }) => {
      const signal = AbortSignal.timeout(5000);
      let response: Response;
      try {
        response = await fetch("https://api.resend.com/emails", {
          method: "POST", signal, redirect: "error",
          headers: {
            Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json",
            ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
          },
          body: JSON.stringify({ from, to: [to], subject, text }),
        });
      } catch {
        throw new EmailDeliveryError(signal.aborted ? "timeout" : "unavailable");
      }
      // Only the status is needed. Resend's response body can contain Guest details.
      void response.body?.cancel().catch(() => {});
      if (response.ok) return;
      if (response.status === 429) throw new EmailDeliveryError("rate-limited");
      if (response.status >= 500) throw new EmailDeliveryError("unavailable");
      throw new EmailDeliveryError("rejected");
    };
  }

  // Keep email contents out of server logs. The local inbox is ignored by Git.
  return async ({ to, subject, text }) => {
    await mkdir(".local-mail", { recursive: true, mode: 0o700 });
    await writeFile(`.local-mail/${Date.now()}-${randomUUID()}.txt`, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
  };
}
