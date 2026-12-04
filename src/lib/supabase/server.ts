import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // The proxy refreshes the session, so this is safe to ignore.
          }
        },
      },
    },
  );
}

/** Returns the signed-in Supabase user (verified with the Auth server), or null. */
export async function getUser() {
  // The Supabase auth client reads the clock (session expiry). With
  // partialPrefetching, cookies() can resolve during prerender, so mark
  // everything below as request-time IO before touching Supabase.
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}
