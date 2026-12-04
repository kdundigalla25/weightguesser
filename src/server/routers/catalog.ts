import { TRPCError } from "@trpc/server";
import { asc, count, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { categories, objectCategories, objects, rounds } from "@/db/schema";
import { adminProcedure, publicProcedure, router } from "../trpc";

export const categoryRouter = router({
  /** Public: all categories with how many objects each has. */
  list: publicProcedure.query(async ({ ctx }) => {
    return ctx.db
      .select({ id: categories.id, name: categories.name, objectCount: count(objectCategories.objectId) })
      .from(categories)
      .leftJoin(objectCategories, eq(objectCategories.categoryId, categories.id))
      .groupBy(categories.id)
      .orderBy(asc(categories.name));
  }),

  /** Admin: add a category. */
  create: adminProcedure
    .input(z.object({ name: z.string().trim().min(1).max(60) }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .insert(categories)
        .values({ name: input.name })
        .onConflictDoNothing()
        .returning();
      return row ?? (await ctx.db.query.categories.findFirst({ where: eq(categories.name, input.name) }))!;
    }),
});

export const objectRouter = router({
  /** Admin: paginated catalog including true weights. */
  list: adminProcedure
    .input(z.object({ page: z.number().int().min(1).default(1), pageSize: z.number().int().min(1).max(100).default(20) }))
    .query(async ({ ctx, input }) => {
      const [{ total }] = await ctx.db.select({ total: count() }).from(objects);
      const items = await ctx.db.query.objects.findMany({
        orderBy: desc(objects.createdAt),
        limit: input.pageSize,
        offset: (input.page - 1) * input.pageSize,
        with: { objectCategories: { with: { category: true } } },
      });
      return {
        page: input.page,
        pageSize: input.pageSize,
        total,
        items: items.map(({ objectCategories: oc, ...o }) => ({
          ...o,
          categories: oc.map((x) => ({ id: x.category.id, name: x.category.name })),
        })),
      };
    }),

  /** Admin: add an object (image already uploaded to Supabase Storage). */
  create: adminProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(500).nullish(),
        actualWeightGrams: z.number().positive().max(99_999_999),
        dimensionsCm: z.string().trim().max(64).nullish(),
        asset2dUrl: z.string().min(1),
        categoryIds: z.array(z.uuid()).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(async (tx) => {
        const [obj] = await tx
          .insert(objects)
          .values({
            name: input.name,
            description: input.description || null,
            actualWeightGrams: input.actualWeightGrams,
            dimensionsCm: input.dimensionsCm || null,
            asset2dUrl: input.asset2dUrl,
          })
          .returning();
        if (input.categoryIds.length) {
          await tx
            .insert(objectCategories)
            .values(input.categoryIds.map((categoryId) => ({ objectId: obj.id, categoryId })));
        }
        return obj;
      });
    }),

  /** Admin: remove an object that is not used by any game yet. */
  delete: adminProcedure.input(z.object({ id: z.uuid() })).mutation(async ({ ctx, input }) => {
    const used = await ctx.db.query.rounds.findFirst({ where: eq(rounds.objectId, input.id) });
    if (used) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "This object has already appeared in games, so it can't be deleted.",
      });
    }
    await ctx.db.delete(objects).where(eq(objects.id, input.id));
    return { ok: true };
  }),
});
