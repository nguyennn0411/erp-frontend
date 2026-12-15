import { Suspense } from "react";

import { PrintView } from "@/features/fulfillment/print-view";

export default function Page() {
  return (
    <Suspense>
      <PrintView />
    </Suspense>
  );
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
