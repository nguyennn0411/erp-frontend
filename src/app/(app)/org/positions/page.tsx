import { PositionsView } from "@/features/org/positions-view";

export default function Page() {
  return <PositionsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
