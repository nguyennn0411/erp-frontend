import { DashboardView } from "@/features/dashboard/dashboard-view";

export default function DashboardPage() {
  return <DashboardView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
