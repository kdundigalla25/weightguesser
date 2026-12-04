"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return (
    <button
      className="text-stone-600 hover:text-brand"
      onClick={async () => {
        await createClient().auth.signOut();
        queryClient.clear();
        router.push("/");
        router.refresh();
      }}
    >
      Sign out
    </button>
  );
}
