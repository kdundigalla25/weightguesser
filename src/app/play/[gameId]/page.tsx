import { Suspense } from "react";
import { PlayGame } from "@/components/play-game";

async function Game({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  return <PlayGame gameId={gameId} />;
}

export default function PlayPage(props: PageProps<"/play/[gameId]">) {
  return (
    <Suspense fallback={<div className="card h-96 animate-pulse" />}>
      <Game params={props.params} />
    </Suspense>
  );
}
