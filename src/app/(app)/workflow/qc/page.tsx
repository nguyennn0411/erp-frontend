import { QcView } from "@/features/workflow/qc-view";

export default function Page() {
  return <QcView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
