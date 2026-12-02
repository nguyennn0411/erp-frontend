import { WarehousesView } from "@/features/inventory/warehouses-view";

export default function Page() {
  return <WarehousesView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
