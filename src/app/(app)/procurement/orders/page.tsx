import { Suspense } from "react";

import { PurchaseOrdersView } from "@/features/procurement/purchase-orders-view";

export default function Page() {
  // reads ?open= (useSearchParams) on the client
  return (
    <Suspense>
      <PurchaseOrdersView />
    </Suspense>
  );
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
