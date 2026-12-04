import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import { games, objectCategories, objects, rounds } from "@/db/schema";
import { protectedProcedure, router } from "../trpc";

const TOTAL_ROUNDS = 5;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the player may see about an object before guessing: no weight. */
function publicObject(o: typeof objects.$inferSelect) {
  return {
    objectId: o.id,
    name: o.name,
    description: o.description,
    dimensionsCm: o.dimensionsCm,
    asset2dUrl: o.asset2dUrl,
  };
}

/** Full game state for its owner. Hides the active object's weight and future rounds. */
async function loadGameState(db: DB, gameId: string, userId: string) {
  const game = await db.query.games.findFirst({
    where: and(eq(games.id, gameId), eq(games.userId, userId)),
    with: {
      category: true,
      rounds: { with: { object: true }, orderBy: asc(rounds.roundNumber) },
    },
  });
  if (!game) throw new TRPCError({ code: "NOT_FOUND", message: "Game not found." });

  const completedRounds = game.rounds
    .filter((r) => r.submittedAt !== null)
    .map((r) => ({
      roundNumber: r.roundNumber,
      object: publicObject(r.object),
      guessedWeightGrams: r.guessedWeightGrams!,
      actualWeightGrams: r.object.actualWeightGrams,
      roundScore: r.roundScore!,
    }));

  const active =
    game.status === "in_progress"
      ? game.rounds.find((r) => r.roundNumber === game.currentRound)
      : undefined;

  return {
    gameId: game.id,
    status: game.status,
    category: game.category ? { id: game.category.id, name: game.category.name } : null,
    currentRound: game.currentRound,
    totalRounds: game.totalRounds,
    totalScore: game.totalScore,
    createdAt: game.createdAt,
    completedAt: game.completedAt,
    activeObject: active ? publicObject(active.object) : null,
    completedRounds,
  };
}

export const gameRouter = router({
  /** Start a new 5-round game with 5 random distinct objects (optionally from one category). */
  create: protectedProcedure
    .input(z.object({ categoryId: z.uuid().nullish() }))
    .mutation(async ({ ctx, input }) => {
      const categoryId = input.categoryId ?? null;

      const picked = categoryId
        ? await ctx.db
            .select({ id: objects.id })
            .from(objects)
            .innerJoin(objectCategories, eq(objectCategories.objectId, objects.id))
            .where(eq(objectCategories.categoryId, categoryId))
            .orderBy(sql`random()`)
            .limit(TOTAL_ROUNDS)
        : await ctx.db
            .select({ id: objects.id })
            .from(objects)
            .orderBy(sql`random()`)
            .limit(TOTAL_ROUNDS);

      if (picked.length < TOTAL_ROUNDS) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Need at least ${TOTAL_ROUNDS} objects${categoryId ? " in this category" : ""} to start a game.`,
        });
      }

      const gameId = await ctx.db.transaction(async (tx) => {
        const [game] = await tx
          .insert(games)
          .values({ userId: ctx.profile.id, categoryId })
          .returning({ id: games.id });
        await tx.insert(rounds).values(
          picked.map((o, i) => ({ gameId: game.id, objectId: o.id, roundNumber: i + 1 })),
        );
        return game.id;
      });

      return loadGameState(ctx.db, gameId, ctx.profile.id);
    }),

  /** Current state of one of my games (resume an active game or show the summary). */
  get: protectedProcedure
    .input(z.object({ gameId: z.uuid() }))
    .query(({ ctx, input }) => loadGameState(ctx.db, input.gameId, ctx.profile.id)),

  /** Lock in a guess for the current round, reveal the weight, and advance. */
  guess: protectedProcedure
    .input(
      z.object({
        gameId: z.uuid(),
        roundNumber: z.number().int().min(1).max(TOTAL_ROUNDS),
        guessedWeightGrams: z.number().finite().min(0).max(99_999_999),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const guess = round2(input.guessedWeightGrams);

      const result = await ctx.db.transaction(async (tx) => {
        // Lock the game row so double-clicks can't score a round twice.
        const [game] = await tx
          .select()
          .from(games)
          .where(and(eq(games.id, input.gameId), eq(games.userId, ctx.profile.id)))
          .for("update");
        if (!game) throw new TRPCError({ code: "NOT_FOUND", message: "Game not found." });
        if (game.status === "completed" || game.currentRound !== input.roundNumber) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Round ${input.roundNumber} has already been scored or is not the current round.`,
          });
        }

        const [row] = await tx
          .select({ round: rounds, object: objects })
          .from(rounds)
          .innerJoin(objects, eq(objects.id, rounds.objectId))
          .where(and(eq(rounds.gameId, game.id), eq(rounds.roundNumber, input.roundNumber)));

        const actual = row.object.actualWeightGrams;
        const roundScore = round2(Math.abs(actual - guess));
        const totalScore = round2(game.totalScore + roundScore);
        const isLast = input.roundNumber >= game.totalRounds;

        await tx
          .update(rounds)
          .set({ guessedWeightGrams: guess, roundScore, submittedAt: new Date() })
          .where(eq(rounds.id, row.round.id));

        await tx
          .update(games)
          .set(
            isLast
              ? { totalScore, status: "completed", completedAt: new Date() }
              : { totalScore, currentRound: input.roundNumber + 1 },
          )
          .where(eq(games.id, game.id));

        let nextRound = null;
        if (!isLast) {
          const [next] = await tx
            .select({ object: objects })
            .from(rounds)
            .innerJoin(objects, eq(objects.id, rounds.objectId))
            .where(and(eq(rounds.gameId, game.id), eq(rounds.roundNumber, input.roundNumber + 1)));
          nextRound = { roundNumber: input.roundNumber + 1, object: publicObject(next.object) };
        }

        return {
          gameId: game.id,
          roundNumber: input.roundNumber,
          objectName: row.object.name,
          guessedWeightGrams: guess,
          actualWeightGrams: actual,
          roundScore,
          totalScore,
          status: isLast ? ("completed" as const) : ("in_progress" as const),
          nextRound,
        };
      });

      return result;
    }),

  /** My past and in-progress games, plus summary stats. */
  myHistory: protectedProcedure.query(async ({ ctx }) => {
    const list = await ctx.db.query.games.findMany({
      where: eq(games.userId, ctx.profile.id),
      orderBy: desc(games.createdAt),
      limit: 50,
      with: {
        category: { columns: { name: true } },
        rounds: {
          orderBy: asc(rounds.roundNumber),
          with: { object: { columns: { name: true, actualWeightGrams: true } } },
        },
      },
    });

    const completed = list.filter((g) => g.status === "completed");
    const scores = completed.map((g) => g.totalScore);

    return {
      stats: {
        gamesPlayed: completed.length,
        bestScore: scores.length ? Math.min(...scores) : null,
        averageScore: scores.length ? round2(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      },
      games: list.map((g) => ({
        gameId: g.id,
        status: g.status,
        categoryName: g.category?.name ?? null,
        currentRound: g.currentRound,
        totalScore: g.totalScore,
        createdAt: g.createdAt,
        completedAt: g.completedAt,
        // Only reveal rounds that were already played.
        rounds: g.rounds
          .filter((r) => r.submittedAt !== null)
          .map((r) => ({
            roundNumber: r.roundNumber,
            objectName: r.object.name,
            guessedWeightGrams: r.guessedWeightGrams!,
            actualWeightGrams: r.object.actualWeightGrams,
            roundScore: r.roundScore!,
          })),
      })),
    };
  }),
});
