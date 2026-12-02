import { RequestsView } from "@/features/procurement/requests-view";

export default function Page() {
  return <RequestsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
