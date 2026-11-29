import { LeaveView } from "@/features/leave/leave-view";

export default function Page() {
  return <LeaveView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
