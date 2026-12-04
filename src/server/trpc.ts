import "server-only";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { db } from "@/db";
import { getUser } from "@/lib/supabase/server";
import { ensureProfile } from "./profile";

export async function createContext() {
  const user = await getUser();
  return { db, user };
}
export type Context = Awaited<ReturnType<typeof createContext>>;

const t = initTRPC.context<Context>().create({ transformer: superjson });

export const router = t.router;
export const createCallerFactory = t.createCallerFactory;

/** Anyone, signed in or not. */
export const publicProcedure = t.procedure;

/** Requires a Supabase session. Adds `ctx.profile`. */
export const protectedProcedure = t.procedure.use(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: "Please log in." });
  const profile = await ensureProfile(ctx.user, ctx.db);
  return next({ ctx: { ...ctx, user: ctx.user, profile } });
});

/** Requires a signed-in user whose profile has is_admin = true. */
export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
  if (!ctx.profile.isAdmin) throw new TRPCError({ code: "FORBIDDEN", message: "Admins only." });
  return next();
});
