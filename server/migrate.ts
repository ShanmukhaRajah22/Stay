import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connectDatabase } from "./db/database.ts";
import { readMigrationDatabaseUrl } from "./env.ts";

const { db, pool } = connectDatabase(readMigrationDatabaseUrl());
try {
  await migrate(db, { migrationsFolder: "server/migrations" });
  console.log("Stay database is up to date.");
} finally {
  await pool.end();
}
