# WeightGuessr

Look at an object, guess its weight. Five rounds per game; your score is the total grams you were off (lower is better).

**Stack:** Next.js 16 (App Router) · Supabase (Auth, Postgres, Storage) · tRPC v11 + TanStack Query · Drizzle ORM · Tailwind CSS v4 · deployed on Vercel.

## Setup

### 1. Supabase project
1. Create a project at supabase.com.
2. **Authentication → Sign In / Providers → Email:** for development, turn off **Confirm email** so sign-up logs you in right away. (If you leave it on, also add `http://localhost:3000/auth/callback` and your Vercel URL + `/auth/callback` under **Authentication → URL Configuration → Redirect URLs**.)

### 2. Environment
```bash
cp .env.example .env.local
cp .env.example .env        # drizzle-kit and the seed script read .env
```
Fill in both files from the Supabase dashboard (the **Connect** button gives the pooler URLs; use your database password).

### 3. Install, migrate, seed
```bash
npm install
npm run db:migrate          # creates the 6 tables from drizzle/0000_init.sql
npm run db:seed             # 5 categories + 21 starter objects
```
Then open **SQL Editor** in Supabase and run `supabase/setup.sql` (image bucket + admin-only upload policies).

### 4. Images
Seeded objects look for `public/objects/<slug>.jpg` (slugs are in `src/db/seed.ts`, e.g. `basketball.jpg`). Take your own photos or use images you have rights to. Missing images show a placeholder. Objects added from the Admin page are uploaded to Supabase Storage instead.

### 5. Run
```bash
npm run dev
```
Sign up, then make yourself an admin in the SQL editor:
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'you@example.com');
```

## Deploy to Vercel
Import the GitHub repo in Vercel and add these environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL` (transaction pooler, port 6543). Run migrations from your machine, not on Vercel.

## Database (Drizzle: `src/db/schema.ts`)

| Table | Columns | Relationships |
|---|---|---|
| `profiles` | id uuid PK, username varchar(32), is_admin boolean, created_at timestamptz | id → `auth.users.id` (1:1) |
| `categories` | id uuid PK, name varchar(60) unique, created_at timestamptz | |
| `objects` | id uuid PK, name varchar(120), description text?, actual_weight_grams numeric(10,2) > 0, dimensions_cm varchar(64)?, asset_2d_url text, created_at timestamptz | |
| `object_categories` | object_id uuid, category_id uuid (composite PK) | → objects, → categories (**many-to-many** join) |
| `games` | id uuid PK, user_id uuid, category_id uuid?, status varchar(20), current_round smallint 1–5, total_rounds smallint, total_score numeric(12,2), created_at, completed_at? | user_id → profiles (**many-to-one**), category_id → categories (many-to-one) |
| `rounds` | id uuid PK, game_id uuid, object_id uuid, round_number smallint 1–5, guessed_weight_grams numeric(10,2)?, round_score numeric(10,2)?, submitted_at? | game_id → games, object_id → objects (many-to-one; also a games ↔ objects join). Unique (game_id, round_number) and (game_id, object_id) |

RLS is enabled on every table with no policies, so Supabase's public Data API can't touch them. The server talks to Postgres directly through Drizzle, and tRPC handles authorization.

## API: tRPC procedures (`/api/trpc`)

| Procedure | Type | Access | Input → Output |
|---|---|---|---|
| `profile.me` | query | Auth | – → `{ id, username, isAdmin, email }` |
| `profile.update` | mutation | Auth | `{ username }` → `{ id, username }` |
| `category.list` | query | Public | – → `[{ id, name, objectCount }]` |
| `category.create` | mutation | Admin | `{ name }` → category |
| `game.create` | mutation | Auth | `{ categoryId? }` → game state (below) |
| `game.get` | query | Auth (own games) | `{ gameId }` → game state |
| `game.guess` | mutation | Auth (own games) | `{ gameId, roundNumber, guessedWeightGrams }` → `{ gameId, roundNumber, objectName, guessedWeightGrams, actualWeightGrams, roundScore, totalScore, status, nextRound: { roundNumber, object } \| null }` |
| `game.myHistory` | query | Auth | – → `{ stats: { gamesPlayed, bestScore, averageScore }, games: [{ gameId, status, categoryName, currentRound, totalScore, createdAt, completedAt, rounds: [...] }] }` |
| `leaderboard.top` | query | Public | `{ categoryId?, limit? }` → `[{ gameId, username, totalScore, completedAt }]` |
| `object.list` | query | Admin | `{ page?, pageSize? }` → `{ page, pageSize, total, items: [object + categories] }` |
| `object.create` | mutation | Admin | `{ name, description?, actualWeightGrams, dimensionsCm?, asset2dUrl, categoryIds[] }` → object |
| `object.delete` | mutation | Admin | `{ id }` → `{ ok }` (CONFLICT if used in a game) |

**Game state:** `{ gameId, status, category, currentRound, totalRounds, totalScore, createdAt, completedAt, activeObject: { objectId, name, description, dimensionsCm, asset2dUrl } | null, completedRounds: [{ roundNumber, object, guessedWeightGrams, actualWeightGrams, roundScore }] }`. The active object's weight is never sent before the guess is submitted.

**Errors:** `UNAUTHORIZED` (not logged in), `FORBIDDEN` (not admin), `NOT_FOUND` (game missing or not yours), `BAD_REQUEST` (invalid input or fewer than 5 objects), `CONFLICT` (round already scored or out of order).

## Project layout
```
src/
  db/schema.ts            tables + Drizzle relations
  db/seed.ts              starter catalog
  server/trpc.ts          context, public/protected/admin procedures
  server/routers/         game, catalog (category + object), leaderboard, _app
  app/api/trpc/[trpc]/    tRPC HTTP handler
  app/                    pages: / login play/[gameId] history leaderboard admin
  proxy.ts                refreshes Supabase session, guards pages
supabase/setup.sql        storage bucket + policies
drizzle/                  generated SQL migrations
```
