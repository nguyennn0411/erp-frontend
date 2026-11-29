import { PlatformCompaniesView } from "@/features/platform/platform-views";

export default function PlatformCompaniesPage() {
  return <PlatformCompaniesView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
