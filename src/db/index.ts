import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pgClient?: postgres.Sql };

// `prepare: false` is required for Supabase's transaction pooler (port 6543),
// which is what you should use on Vercel.
const client =
  globalForDb.pgClient ??
  postgres(process.env.DATABASE_URL ?? "postgres://invalid", { prepare: false });

if (process.env.NODE_ENV !== "production") globalForDb.pgClient = client;

export const db = drizzle(client, { schema });
export type DB = typeof db;
