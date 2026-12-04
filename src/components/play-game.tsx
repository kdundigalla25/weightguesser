"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ObjectImage } from "@/components/object-image";
import { formatScore, formatWeight, toGrams, UNITS, type Unit } from "@/lib/units";
import { useTRPC } from "@/trpc/client";

export function PlayGame({ gameId }: { gameId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const router = useRouter();
  const gameQuery = useQuery(trpc.game.get.queryOptions({ gameId }));

  const [value, setValue] = useState("");
  const [unit, setUnit] = useState<Unit>("g");

  const guess = useMutation(
    trpc.game.guess.mutationOptions({
      onSuccess: () => {
        setValue("");
        queryClient.invalidateQueries({ queryKey: trpc.game.myHistory.queryKey() });
      },
    }),
  );
  const playAgain = useMutation(
    trpc.game.create.mutationOptions({ onSuccess: (g) => router.push(`/play/${g.gameId}`) }),
  );

  if (gameQuery.isPending) return <div className="card h-96 animate-pulse" />;
  if (gameQuery.error)
    return (
      <div className="card text-center">
        <p className="text-red-600">{gameQuery.error.message}</p>
        <Link href="/" className="btn mt-4">Back home</Link>
      </div>
    );

  const game = gameQuery.data;
  const reveal = guess.data;

  function next() {
    guess.reset();
    queryClient.invalidateQueries({ queryKey: trpc.game.get.queryKey({ gameId }) });
  }

  // ----- Reveal after a guess -----
  if (reveal) {
    const pct = reveal.actualWeightGrams > 0 ? Math.abs(reveal.guessedWeightGrams - reveal.actualWeightGrams) / reveal.actualWeightGrams : 0;
    const verdict = pct < 0.05 ? "Incredible!" : pct < 0.2 ? "Nice guess!" : pct < 0.5 ? "Not bad." : "Way off!";
    return (
      <div className="card mx-auto max-w-lg text-center">
        <p className="text-sm font-medium text-stone-500">Round {reveal.roundNumber} of {game.totalRounds}</p>
        <h2 className="mt-1 text-2xl font-bold">{reveal.objectName}</h2>
        <p className="mt-2 text-3xl font-extrabold text-brand">{verdict}</p>
        <dl className="mt-6 grid grid-cols-2 gap-4 text-left">
          <div className="rounded-xl bg-stone-100 p-4">
            <dt className="text-xs uppercase text-stone-500">Your guess</dt>
            <dd className="text-lg font-semibold">{formatWeight(reveal.guessedWeightGrams)}</dd>
          </div>
          <div className="rounded-xl bg-orange-50 p-4">
            <dt className="text-xs uppercase text-stone-500">Actual weight</dt>
            <dd className="text-lg font-semibold">{formatWeight(reveal.actualWeightGrams)}</dd>
          </div>
        </dl>
        <p className="mt-4 text-stone-600">
          Round score: <strong>{formatScore(reveal.roundScore)}</strong> · Total: <strong>{formatScore(reveal.totalScore)}</strong>
        </p>
        <button className="btn mt-6 w-full" onClick={next}>
          {reveal.status === "completed" ? "See final results" : `Next: round ${reveal.roundNumber + 1}`}
        </button>
      </div>
    );
  }

  // ----- Final summary -----
  if (game.status === "completed") {
    return (
      <div className="card mx-auto max-w-2xl">
        <p className="text-center text-sm font-medium text-stone-500">
          Game over{game.category ? ` · ${game.category.name}` : ""}
        </p>
        <h2 className="mt-1 text-center text-4xl font-extrabold">{formatScore(game.totalScore)}</h2>
        <p className="text-center text-stone-600">total grams off (lower is better)</p>
        <table className="mt-6 w-full text-sm">
          <thead>
            <tr className="border-b text-left text-stone-500">
              <th className="py-2">#</th><th>Object</th><th>Guess</th><th>Actual</th><th className="text-right">Off by</th>
            </tr>
          </thead>
          <tbody>
            {game.completedRounds.map((r) => (
              <tr key={r.roundNumber} className="border-b last:border-0">
                <td className="py-2 align-middle">{r.roundNumber}</td>
                <td className="flex items-center gap-2 py-2">
                  <ObjectImage src={r.object.asset2dUrl} alt={r.object.name} className="h-10 w-10 rounded bg-stone-100" />
                  {r.object.name}
                </td>
                <td>{formatWeight(r.guessedWeightGrams, false)}</td>
                <td>{formatWeight(r.actualWeightGrams, false)}</td>
                <td className="text-right font-medium">{formatScore(r.roundScore)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            className="btn"
            disabled={playAgain.isPending}
            onClick={() => playAgain.mutate({ categoryId: game.category?.id ?? null })}
          >
            Play again
          </button>
          <Link href="/leaderboard" className="btn-ghost">Leaderboard</Link>
          <Link href="/history" className="btn-ghost">My games</Link>
        </div>
        {playAgain.error && <p className="mt-2 text-center text-sm text-red-600">{playAgain.error.message}</p>}
      </div>
    );
  }

  // ----- Active round -----
  const obj = game.activeObject!;
  const parsed = Number(value);
  const valid = value.trim() !== "" && Number.isFinite(parsed) && parsed >= 0;

  return (
    <div className="grid gap-6 md:grid-cols-[3fr_2fr]">
      <div className="card flex items-center justify-center bg-white p-4">
        <ObjectImage src={obj.asset2dUrl} alt={obj.name} className="max-h-[420px] w-full" />
      </div>
      <div className="card flex flex-col">
        <div className="flex items-center justify-between text-sm text-stone-500">
          <span>Round {game.currentRound} of {game.totalRounds}</span>
          <span>Total: {formatScore(game.totalScore)}</span>
        </div>
        <div className="mt-2 flex gap-1">
          {Array.from({ length: game.totalRounds }, (_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full ${i < game.currentRound - 1 ? "bg-brand" : i === game.currentRound - 1 ? "bg-orange-300" : "bg-stone-200"}`} />
          ))}
        </div>
        <h2 className="mt-5 text-2xl font-bold">{obj.name}</h2>
        {obj.description && <p className="mt-1 text-stone-600">{obj.description}</p>}
        {obj.dimensionsCm && (
          <p className="mt-3 text-sm text-stone-500">Dimensions: <span className="font-mono">{obj.dimensionsCm} cm</span></p>
        )}

        <form
          className="mt-auto pt-6"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            guess.mutate({
              gameId,
              roundNumber: game.currentRound,
              guessedWeightGrams: Math.round(toGrams(parsed, unit) * 100) / 100,
            });
          }}
        >
          <label className="label" htmlFor="guess">Your guess</label>
          <div className="flex gap-2">
            <input
              id="guess"
              className="input"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              autoFocus
              placeholder="e.g. 450"
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <select className="input !w-24" value={unit} onChange={(e) => setUnit(e.target.value as Unit)}>
              {Object.entries(UNITS).map(([k, u]) => <option key={k} value={k}>{u.label}</option>)}
            </select>
          </div>
          {guess.error && <p className="mt-2 text-sm text-red-600">{guess.error.message}</p>}
          <button className="btn mt-4 w-full" disabled={!valid || guess.isPending}>
            {guess.isPending ? "Weighing…" : "Lock in guess"}
          </button>
        </form>
      </div>
    </div>
  );
}
