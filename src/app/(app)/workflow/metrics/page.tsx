import { MetricsView } from "@/features/workflow/metrics-view";

export default function Page() {
  return <MetricsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
