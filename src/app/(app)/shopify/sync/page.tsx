import { SyncDashboardView } from "@/features/stores/stores-view";

export default function Page() {
  return <SyncDashboardView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
