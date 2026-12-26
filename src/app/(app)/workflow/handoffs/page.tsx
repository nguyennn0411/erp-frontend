import { HandoffsView } from "@/features/workflow/handoffs";

export default function Page() {
  return <HandoffsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
