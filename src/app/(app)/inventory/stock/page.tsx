import { StockView } from "@/features/inventory/stock-view";

export default function Page() {
  return <StockView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
