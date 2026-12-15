import { TeamView } from "@/features/workflow/team-view";

export default function Page() {
  return <TeamView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
