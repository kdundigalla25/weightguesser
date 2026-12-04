import { relations } from "drizzle-orm";
import {
  boolean,
  check,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { authUsers } from "drizzle-orm/supabase";
import { sql } from "drizzle-orm";

/**
 * WeightGuessr schema
 *
 *   profiles ──< games ──< rounds >── objects
 *                  │                    │
 *                  └──> categories <────┘ (via object_categories)
 *
 * Many-to-one:  games → profiles, games → categories, rounds → games, rounds → objects
 * Many-to-many: objects ↔ categories (join table object_categories)
 *               games ↔ objects (join table rounds)
 *
 * RLS is enabled on every table with no policies, so Supabase's public Data API
 * cannot read them. The app talks to Postgres directly through Drizzle on the
 * server, which bypasses RLS, and tRPC does the authorization.
 */

const weight = (name: string) =>
  numeric(name, { precision: 10, scale: 2, mode: "number" });

// One row per Supabase Auth user. Created on first authenticated request.
export const profiles = pgTable("profiles", {
  id: uuid("id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  username: varchar("username", { length: 32 }).notNull(),
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 60 }).notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const objects = pgTable(
  "objects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    actualWeightGrams: weight("actual_weight_grams").notNull(),
    dimensionsCm: varchar("dimensions_cm", { length: 64 }),
    asset2dUrl: text("asset_2d_url").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("objects_weight_positive", sql`${t.actualWeightGrams} > 0`)],
).enableRLS();

// Join table: many objects ↔ many categories.
export const objectCategories = pgTable(
  "object_categories",
  {
    objectId: uuid("object_id")
      .notNull()
      .references(() => objects.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.objectId, t.categoryId] })],
).enableRLS();

export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    // Null means "all categories".
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    status: varchar("status", { length: 20, enum: ["in_progress", "completed"] })
      .notNull()
      .default("in_progress"),
    currentRound: smallint("current_round").notNull().default(1),
    totalRounds: smallint("total_rounds").notNull().default(5),
    totalScore: numeric("total_score", { precision: 12, scale: 2, mode: "number" })
      .notNull()
      .default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    check("games_current_round_range", sql`${t.currentRound} between 1 and 5`),
    check("games_status_valid", sql`${t.status} in ('in_progress', 'completed')`),
  ],
).enableRLS();

export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    objectId: uuid("object_id")
      .notNull()
      .references(() => objects.id),
    roundNumber: smallint("round_number").notNull(),
    guessedWeightGrams: weight("guessed_weight_grams"),
    roundScore: weight("round_score"),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
  },
  (t) => [
    unique("rounds_game_round_unique").on(t.gameId, t.roundNumber),
    unique("rounds_game_object_unique").on(t.gameId, t.objectId),
    check("rounds_round_number_range", sql`${t.roundNumber} between 1 and 5`),
    check("rounds_guess_nonneg", sql`${t.guessedWeightGrams} >= 0`),
  ],
).enableRLS();

// ---------- Relations (used by db.query.* with `with: {...}`) ----------

export const profilesRelations = relations(profiles, ({ many }) => ({
  games: many(games),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  objectCategories: many(objectCategories),
  games: many(games),
}));

export const objectsRelations = relations(objects, ({ many }) => ({
  objectCategories: many(objectCategories),
  rounds: many(rounds),
}));

export const objectCategoriesRelations = relations(objectCategories, ({ one }) => ({
  object: one(objects, { fields: [objectCategories.objectId], references: [objects.id] }),
  category: one(categories, {
    fields: [objectCategories.categoryId],
    references: [categories.id],
  }),
}));

export const gamesRelations = relations(games, ({ one, many }) => ({
  user: one(profiles, { fields: [games.userId], references: [profiles.id] }),
  category: one(categories, { fields: [games.categoryId], references: [categories.id] }),
  rounds: many(rounds),
}));

export const roundsRelations = relations(rounds, ({ one }) => ({
  game: one(games, { fields: [rounds.gameId], references: [games.id] }),
  object: one(objects, { fields: [rounds.objectId], references: [objects.id] }),
}));
