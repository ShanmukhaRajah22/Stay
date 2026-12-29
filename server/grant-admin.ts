import { and, eq } from "drizzle-orm";
import { accountEmail } from "../shared/account-forms.ts";
import { connectDatabase } from "./database.ts";
import { readDatabaseUrl } from "./env.ts";
import { user } from "./schema.ts";

const email = accountEmail.safeParse(process.argv[2]?.trim().toLowerCase());
if (!email.success || process.argv.length !== 3) {
  console.error("Usage: npm run admin:grant -- guest@example.com");
  process.exit(1);
}

const { db, pool } = connectDatabase(readDatabaseUrl());
try {
  const updated = await db.update(user)
    .set({ role: "site-admin", updatedAt: new Date() })
    .where(and(eq(user.email, email.data), eq(user.emailVerified, true)))
    .returning({ id: user.id });
  if (updated.length === 0) {
    console.error("A verified account with that email is required.");
    process.exitCode = 1;
  } else {
    console.log("Site Admin access granted.");
  }
} finally {
  await pool.end();
}
