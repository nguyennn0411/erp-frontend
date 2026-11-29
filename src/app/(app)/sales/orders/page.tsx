import { OrdersView } from "@/features/sales/orders-view";

export default function Page() {
  return <OrdersView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
