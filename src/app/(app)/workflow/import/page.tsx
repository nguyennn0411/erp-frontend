import { ImportView } from "@/features/workflow/import-view";

export default function Page() {
  return <ImportView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
