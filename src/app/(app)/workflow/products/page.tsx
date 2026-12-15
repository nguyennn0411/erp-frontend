import { WfProductsView } from "@/features/workflow/products-view";

export default function Page() {
  return <WfProductsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
