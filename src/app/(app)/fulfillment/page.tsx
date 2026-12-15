import { BoardView } from "@/features/fulfillment/board-view";

export default function Page() {
  return <BoardView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
