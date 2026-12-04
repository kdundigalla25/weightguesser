import { eq } from "drizzle-orm";
import { z } from "zod";
import { profiles } from "@/db/schema";
import { protectedProcedure, router } from "../trpc";
import { categoryRouter, objectRouter } from "./catalog";
import { gameRouter } from "./game";
import { leaderboardRouter } from "./leaderboard";

const profileRouter = router({
  /** My profile (created automatically on first login). */
  me: protectedProcedure.query(({ ctx }) => ({
    id: ctx.profile.id,
    username: ctx.profile.username,
    isAdmin: ctx.profile.isAdmin,
    email: ctx.user.email ?? null,
  })),

  /** Change my display name. */
  update: protectedProcedure
    .input(z.object({ username: z.string().trim().min(2).max(32) }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .update(profiles)
        .set({ username: input.username })
        .where(eq(profiles.id, ctx.profile.id))
        .returning();
      return { id: row.id, username: row.username };
    }),
});

export const appRouter = router({
  profile: profileRouter,
  game: gameRouter,
  leaderboard: leaderboardRouter,
  category: categoryRouter,
  object: objectRouter,
});

export type AppRouter = typeof appRouter;
