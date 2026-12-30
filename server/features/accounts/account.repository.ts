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

export async function syncNeonAccount(db: Database, identity: { id: string; name: string; email: string; emailVerified: boolean }) {
  const profile = { ...identity, id: `neon:${identity.id}` };
  const fields = { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified };
  const [saved] = await db.select(fields).from(user).where(eq(user.id, profile.id));
  if (saved && saved.name === profile.name && saved.email === profile.email && saved.emailVerified === profile.emailVerified) return saved;

  // A managed account can update its own profile. Email matching alone never grants access to an existing account.
  const [updated] = await db.insert(user).values(profile).onConflictDoUpdate({
    target: user.id,
    set: { name: profile.name, email: profile.email, emailVerified: profile.emailVerified, updatedAt: new Date() },
  }).returning(fields);
  return updated;
}
