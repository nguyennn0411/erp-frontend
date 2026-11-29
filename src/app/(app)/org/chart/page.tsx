import { OrgChartView } from "@/features/org/departments-view";

export default function Page() {
  return <OrgChartView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
