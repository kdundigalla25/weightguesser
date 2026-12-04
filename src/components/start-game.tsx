"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useTRPC } from "@/trpc/client";

export function StartGame({ loggedIn }: { loggedIn: boolean }) {
  const trpc = useTRPC();
  const router = useRouter();
  const [categoryId, setCategoryId] = useState("");
  const categories = useQuery(trpc.category.list.queryOptions());
  const create = useMutation(
    trpc.game.create.mutationOptions({
      onSuccess: (game) => router.push(`/play/${game.gameId}`),
    }),
  );

  if (!loggedIn) {
    return (
      <div className="card mx-auto max-w-md text-center">
        <p className="text-stone-600">Log in to play. Your games and scores are saved to your account.</p>
        <Link href="/login" className="btn mt-4 w-full">Log in or sign up</Link>
      </div>
    );
  }

  return (
    <div className="card mx-auto max-w-md space-y-4">
      <div>
        <label className="label" htmlFor="category">Category</label>
        <select
          id="category"
          className="input"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
        >
          <option value="">Everything (mixed)</option>
          {categories.data?.map((c) => (
            <option key={c.id} value={c.id} disabled={c.objectCount < 5}>
              {c.name} ({c.objectCount} objects{c.objectCount < 5 ? ", needs 5" : ""})
            </option>
          ))}
        </select>
      </div>
      <button
        className="btn w-full text-lg"
        disabled={create.isPending}
        onClick={() => create.mutate({ categoryId: categoryId || null })}
      >
        {create.isPending ? "Picking objects…" : "Start a 5-round game"}
      </button>
      {create.error && <p className="text-sm text-red-600">{create.error.message}</p>}
    </div>
  );
}
