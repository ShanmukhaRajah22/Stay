import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { Resend } from "resend";
import type { AccountEmail } from "./auth.ts";

export function createEmailSender(apiKey?: string, from?: string) {
  if (apiKey && from) {
    const resend = new Resend(apiKey);
    return async ({ to, subject, link }: AccountEmail) => {
      const { error } = await resend.emails.send({ from, to, subject, text: `${subject}\n\n${link}\n\nIf you did not request this email, you can ignore it.` });
      if (error) throw new Error("Email delivery was rejected.");
    };
  }

  // Keep development links out of server logs. The local inbox is ignored by Git.
  return async ({ to, subject, link }: AccountEmail) => {
    await mkdir(".local-mail", { recursive: true, mode: 0o700 });
    await writeFile(`.local-mail/${Date.now()}-${randomUUID()}.txt`, `To: ${to}\nSubject: ${subject}\n\n${link}\n`, { mode: 0o600 });
  };
}
