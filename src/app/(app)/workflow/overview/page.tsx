import { OverviewView } from "@/features/workflow/overview-view";

export default function Page() {
  return <OverviewView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
