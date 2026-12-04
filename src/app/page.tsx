import Link from "next/link";
import { Suspense } from "react";
import { StartGame } from "@/components/start-game";
import { getUser } from "@/lib/supabase/server";

async function StartGameForUser() {
  const user = await getUser();
  return <StartGame loggedIn={!!user} />;
}

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="pt-6 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
          How heavy is <span className="text-brand">that</span>?
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-stone-600">
          Look at an object, guess its weight. Five rounds per game. Your score is how many grams you
          were off in total, so <strong>lower is better</strong> and 0 is perfect.
        </p>
      </section>

      <Suspense fallback={<div className="card mx-auto max-w-md h-48 animate-pulse" />}>
        <StartGameForUser />
      </Suspense>

      <section className="grid gap-4 sm:grid-cols-3">
        {[
          ["1. Inspect", "Study the photo, the dimensions and the material hint."],
          ["2. Guess", "Enter your estimate in g, kg, oz or lb."],
          ["3. Reveal", "See the real weight and how far off you were."],
        ].map(([title, body]) => (
          <div key={title} className="card">
            <h3 className="font-semibold">{title}</h3>
            <p className="mt-1 text-sm text-stone-600">{body}</p>
          </div>
        ))}
      </section>

      <p className="text-center text-sm text-stone-500">
        Think you&apos;re good? <Link href="/leaderboard" className="text-brand underline">See the leaderboard</Link>
      </p>
    </div>
  );
}
