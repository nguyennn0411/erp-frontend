import { MovementsView } from "@/features/inventory/movements-view";

export default function Page() {
  return <MovementsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
