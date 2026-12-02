import { ProcurementDashboardView } from "@/features/procurement/dashboard-view";

export default function Page() {
  return <ProcurementDashboardView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
