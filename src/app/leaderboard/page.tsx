"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { formatScore } from "@/lib/units";
import { useTRPC } from "@/trpc/client";

export default function LeaderboardPage() {
  const trpc = useTRPC();
  const [categoryId, setCategoryId] = useState("");
  const categories = useQuery(trpc.category.list.queryOptions());
  const board = useQuery(trpc.leaderboard.top.queryOptions({ categoryId: categoryId || null, limit: 10 }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Leaderboard</h1>
          <p className="text-stone-600">Lowest total grams off across 5 rounds.</p>
        </div>
        <select className="input !w-56" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Mixed games</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      <div className="card !p-0 overflow-hidden">
        {board.isPending ? (
          <div className="h-48 animate-pulse" />
        ) : board.error ? (
          <p className="p-6 text-red-600">{board.error.message}</p>
        ) : board.data.length === 0 ? (
          <p className="p-6 text-center text-stone-600">No completed games here yet. Be the first!</p>
        ) : (
          <table className="w-full">
            <thead className="bg-stone-50 text-left text-sm text-stone-500">
              <tr><th className="px-5 py-3">Rank</th><th>Player</th><th className="px-5 text-right">Score</th></tr>
            </thead>
            <tbody>
              {board.data.map((row, i) => (
                <tr key={row.gameId} className="border-t">
                  <td className="px-5 py-3 font-semibold">{i + 1}</td>
                  <td>{row.username}</td>
                  <td className="px-5 text-right font-mono">{formatScore(row.totalScore)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
