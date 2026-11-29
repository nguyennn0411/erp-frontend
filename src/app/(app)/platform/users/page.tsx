import { PlatformUsersView } from "@/features/platform/platform-views";

export default function PlatformUsersPage() {
  return <PlatformUsersView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
