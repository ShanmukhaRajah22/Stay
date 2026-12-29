import { and, eq } from "drizzle-orm";
import type { Database } from "../../db/database.ts";
import { user } from "../../db/schema.ts";

export async function grantSiteAdmin(db: Database, email: string) {
  const [updated] = await db.update(user)
    .set({ role: "site-admin", updatedAt: new Date() })
    .where(and(eq(user.email, email), eq(user.emailVerified, true)))
    .returning({ id: user.id });
  return Boolean(updated);
}
