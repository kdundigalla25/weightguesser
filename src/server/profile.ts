import "server-only";
import type { User } from "@supabase/supabase-js";
import { eq } from "drizzle-orm";
import { db as defaultDb, type DB } from "@/db";
import { profiles } from "@/db/schema";

/** Gets the profile row for a Supabase user, creating it on first visit. */
export async function ensureProfile(user: User, db: DB = defaultDb) {
  const existing = await db.query.profiles.findFirst({ where: eq(profiles.id, user.id) });
  if (existing) return existing;

  const fromMeta = typeof user.user_metadata?.username === "string" ? user.user_metadata.username : "";
  const username = (fromMeta || user.email?.split("@")[0] || "player").slice(0, 32);

  await db.insert(profiles).values({ id: user.id, username }).onConflictDoNothing();
  return (await db.query.profiles.findFirst({ where: eq(profiles.id, user.id) }))!;
}
