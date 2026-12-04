"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { formatScore, formatWeight } from "@/lib/units";
import { useTRPC } from "@/trpc/client";

export default function HistoryPage() {
  const trpc = useTRPC();
  const history = useQuery(trpc.game.myHistory.queryOptions());
  const [open, setOpen] = useState<string | null>(null);

  if (history.isPending) return <div className="card h-64 animate-pulse" />;
  if (history.error) return <p className="text-red-600">{history.error.message}</p>;

  const { stats, games } = history.data;

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">My games</h1>

      <div className="grid grid-cols-3 gap-4">
        {[
          ["Games played", String(stats.gamesPlayed)],
          ["Best score", stats.bestScore === null ? "–" : formatScore(stats.bestScore)],
          ["Average score", stats.averageScore === null ? "–" : formatScore(stats.averageScore)],
        ].map(([label, val]) => (
          <div key={label} className="card !p-4 text-center">
            <p className="text-xs uppercase text-stone-500">{label}</p>
            <p className="mt-1 text-2xl font-bold">{val}</p>
          </div>
        ))}
      </div>

      {games.length === 0 ? (
        <div className="card text-center">
          <p className="text-stone-600">No games yet.</p>
          <Link href="/" className="btn mt-4">Play your first game</Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {games.map((g) => (
            <li key={g.gameId} className="card !p-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="mr-auto">
                  <p className="font-semibold">
                    {g.status === "completed" ? formatScore(g.totalScore) : `In progress: round ${g.currentRound} of 5`}
                  </p>
                  <p className="text-sm text-stone-500">
                    {g.categoryName ?? "Mixed"} · {new Date(g.createdAt).toLocaleString()}
                  </p>
                </div>
                {g.status === "in_progress" ? (
                  <Link href={`/play/${g.gameId}`} className="btn !py-1.5">Resume</Link>
                ) : (
                  <button className="btn-ghost !py-1.5" onClick={() => setOpen(open === g.gameId ? null : g.gameId)}>
                    {open === g.gameId ? "Hide rounds" : "Show rounds"}
                  </button>
                )}
              </div>
              {open === g.gameId && (
                <table className="mt-3 w-full text-sm">
                  <tbody>
                    {g.rounds.map((r) => (
                      <tr key={r.roundNumber} className="border-t">
                        <td className="py-1.5">{r.roundNumber}. {r.objectName}</td>
                        <td>guessed {formatWeight(r.guessedWeightGrams, false)}</td>
                        <td>actual {formatWeight(r.actualWeightGrams, false)}</td>
                        <td className="text-right font-medium">{formatScore(r.roundScore)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
