import { KpiView } from "@/features/kpi/kpi-view";

export default function Page() {
  return <KpiView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
