import { accountEmail } from "../shared/account-forms.ts";
import { connectDatabase } from "./db/database.ts";
import { readDatabaseUrl } from "./env.ts";
import { grantSiteAdmin } from "./features/accounts/account.repository.ts";

const email = accountEmail.safeParse(process.argv[2]?.trim().toLowerCase());
if (!email.success || process.argv.length !== 3) {
  console.error("Usage: npm run admin:grant -- guest@example.com");
  process.exit(1);
}

const { db, pool } = connectDatabase(readDatabaseUrl());
try {
  if (!await grantSiteAdmin(db, email.data)) {
    console.error("A verified account with that email is required.");
    process.exitCode = 1;
  } else {
    console.log("Site Admin access granted.");
  }
} finally {
  await pool.end();
}
