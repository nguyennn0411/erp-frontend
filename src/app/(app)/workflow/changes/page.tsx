import { ChangesView } from "@/features/workflow/changes";

export default function Page() {
  return <ChangesView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
