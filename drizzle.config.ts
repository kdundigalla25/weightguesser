import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  // Only manage our own tables; leave Supabase's auth/storage schemas alone.
  schemaFilter: ["public"],
  dbCredentials: {
    // Use the direct or session-pooler URL (port 5432) for migrations.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL!,
  },
});
