import { IssuesView } from "@/features/workflow/issues";

export default function Page() {
  return <IssuesView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
