/**
 * Seeds categories and a starter catalog of objects.
 *   npm run db:seed
 *
 * Each object's image is expected at public/objects/<slug>.jpg. Take your own
 * photos (or use images you have rights to) and drop them in. Until you do,
 * the game shows a placeholder image.
 *
 * Weights are typical reference values. If you photograph a real item, weigh it
 * and update the number so the game is fair.
 */
import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const { categories, objects, objectCategories } = schema;

const CATEGORIES = ["Sports", "Kitchen & Food", "Office", "Small Stuff", "Household"] as const;
type Cat = (typeof CATEGORIES)[number];

const OBJECTS: {
  slug: string;
  name: string;
  description: string;
  grams: number;
  dims?: string;
  cats: Cat[];
}[] = [
  { slug: "basketball", name: "Basketball", description: "Official size 7 basketball", grams: 600, dims: "24 x 24 x 24", cats: ["Sports"] },
  { slug: "soccer-ball", name: "Soccer ball", description: "Size 5 match ball", grams: 430, dims: "22 x 22 x 22", cats: ["Sports"] },
  { slug: "baseball", name: "Baseball", description: "Regulation leather baseball", grams: 145, dims: "7.4 x 7.4 x 7.4", cats: ["Sports"] },
  { slug: "tennis-ball", name: "Tennis ball", description: "Pressurized felt-covered ball", grams: 58, dims: "6.7 x 6.7 x 6.7", cats: ["Sports", "Small Stuff"] },
  { slug: "golf-ball", name: "Golf ball", description: "Regulation golf ball", grams: 46, dims: "4.3 x 4.3 x 4.3", cats: ["Sports", "Small Stuff"] },
  { slug: "ping-pong-ball", name: "Ping pong ball", description: "40 mm table tennis ball", grams: 2.7, dims: "4 x 4 x 4", cats: ["Sports", "Small Stuff"] },
  { slug: "hockey-puck", name: "Hockey puck", description: "Vulcanized rubber ice hockey puck", grams: 165, dims: "7.6 x 7.6 x 2.5", cats: ["Sports"] },
  { slug: "volleyball", name: "Volleyball", description: "Indoor size 5 volleyball", grams: 270, dims: "21 x 21 x 21", cats: ["Sports"] },
  { slug: "cast-iron-skillet", name: "Cast iron skillet", description: "10-inch seasoned cast iron pan", grams: 2250, dims: "26 x 26 x 5", cats: ["Kitchen & Food", "Household"] },
  { slug: "banana", name: "Banana", description: "One medium banana, unpeeled", grams: 118, dims: "18 x 4 x 4", cats: ["Kitchen & Food"] },
  { slug: "apple", name: "Apple", description: "One medium apple", grams: 182, dims: "8 x 8 x 8", cats: ["Kitchen & Food"] },
  { slug: "egg", name: "Egg", description: "One large chicken egg, in the shell", grams: 57, dims: "6 x 4.5 x 4.5", cats: ["Kitchen & Food", "Small Stuff"] },
  { slug: "butter-stick", name: "Stick of butter", description: "One wrapped stick", grams: 113, dims: "12 x 3 x 3", cats: ["Kitchen & Food"] },
  { slug: "soda-can", name: "Can of soda (full)", description: "12 fl oz aluminum can, unopened", grams: 383, dims: "12 x 6.6 x 6.6", cats: ["Kitchen & Food"] },
  { slug: "sugar-bag", name: "Bag of sugar", description: "1 kg paper bag of granulated sugar (the bag on the left)", grams: 1000, dims: "19 x 11 x 7", cats: ["Kitchen & Food"] },
  { slug: "paper-ream", name: "Ream of paper", description: "Paper-wrapped ream of 500 sheets of letter-size typewriter bond", grams: 2270, dims: "28 x 21.6 x 5", cats: ["Office"] },
  { slug: "paper-sheet", name: "Sheet of paper", description: "One sheet of 20 lb letter paper", grams: 4.5, dims: "28 x 21.6 x 0.01", cats: ["Office", "Small Stuff"] },
  { slug: "paperclip", name: "Paperclip", description: "Standard steel paperclip", grams: 1, dims: "3.3 x 0.8 x 0.1", cats: ["Office", "Small Stuff"] },
  { slug: "aa-battery", name: "AA battery", description: "Alkaline AA cell", grams: 23, dims: "5 x 1.4 x 1.4", cats: ["Office", "Small Stuff", "Household"] },
  { slug: "penny", name: "US penny", description: "Copper-plated zinc, post-1982", grams: 2.5, dims: "1.9 x 1.9 x 0.15", cats: ["Small Stuff"] },
  { slug: "quarter", name: "US quarter", description: "Copper-nickel clad coin", grams: 5.67, dims: "2.4 x 2.4 x 0.18", cats: ["Small Stuff"] },
];

async function main() {
  const url = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Set DIRECT_URL or DATABASE_URL in .env");
  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });

  await db.insert(categories).values(CATEGORIES.map((name) => ({ name }))).onConflictDoNothing();
  const catRows = await db.select().from(categories);
  const catId = new Map(catRows.map((c) => [c.name, c.id]));

  const existing = new Set((await db.select({ name: objects.name }).from(objects)).map((o) => o.name));
  let added = 0;

  for (const o of OBJECTS) {
    if (existing.has(o.name)) continue;
    const [row] = await db
      .insert(objects)
      .values({
        name: o.name,
        description: o.description,
        actualWeightGrams: o.grams,
        dimensionsCm: o.dims ?? null,
        asset2dUrl: `/objects/${o.slug}.jpg`,
      })
      .returning({ id: objects.id });
    await db
      .insert(objectCategories)
      .values(o.cats.map((c) => ({ objectId: row.id, categoryId: catId.get(c)! })));
    added++;
  }

  console.log(`Seeded ${CATEGORIES.length} categories and ${added} new objects (${existing.size} already existed).`);
  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
