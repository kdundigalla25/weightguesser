import Link from "next/link";
import { getUser } from "@/lib/supabase/server";
import { ensureProfile } from "@/server/profile";
import { SignOutButton } from "./sign-out-button";

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b border-stone-200 bg-white">
      <nav className="mx-auto flex max-w-4xl items-center gap-5 px-4 py-3 text-sm">
        <Link href="/" className="mr-auto flex items-center gap-2 text-lg font-bold tracking-tight">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-white">⚖</span>
          WeightGuessr
        </Link>
        <Link href="/leaderboard" className="hover:text-brand">Leaderboard</Link>
        {children}
      </nav>
    </header>
  );
}

export function NavFallback() {
  return <Shell />;
}

export async function Nav() {
  const user = await getUser();
  if (!user) {
    return (
      <Shell>
        <Link href="/login" className="btn !px-4 !py-1.5">Log in</Link>
      </Shell>
    );
  }
  const profile = await ensureProfile(user);
  return (
    <Shell>
      <Link href="/history" className="hover:text-brand">My games</Link>
      {profile.isAdmin && <Link href="/admin" className="hover:text-brand">Admin</Link>}
      <span className="text-stone-500">{profile.username}</span>
      <SignOutButton />
    </Shell>
  );
}
