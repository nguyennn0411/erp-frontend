import { SuppliersView } from "@/features/procurement/suppliers-view";

export default function Page() {
  return <SuppliersView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
