import { PortalView } from "@/features/portal/portal-view";

export default function Page() {
  return <PortalView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
