import { ProductsView } from "@/features/products/products-view";

export default function Page() {
  return <ProductsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
