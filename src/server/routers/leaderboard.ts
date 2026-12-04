import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { games, profiles } from "@/db/schema";
import { publicProcedure, router } from "../trpc";

export const leaderboardRouter = router({
  /** Public: lowest completed-game scores. Filter by category, or "all" mixed games. */
  top: publicProcedure
    .input(
      z.object({
        categoryId: z.uuid().nullish(),
        limit: z.number().int().min(1).max(50).default(10),
      }),
    )
    .query(async ({ ctx, input }) => {
      return ctx.db
        .select({
          gameId: games.id,
          username: profiles.username,
          totalScore: games.totalScore,
          completedAt: games.completedAt,
        })
        .from(games)
        .innerJoin(profiles, eq(profiles.id, games.userId))
        .where(
          and(
            eq(games.status, "completed"),
            input.categoryId ? eq(games.categoryId, input.categoryId) : isNull(games.categoryId),
          ),
        )
        .orderBy(asc(games.totalScore), asc(games.completedAt))
        .limit(input.limit);
    }),
});
