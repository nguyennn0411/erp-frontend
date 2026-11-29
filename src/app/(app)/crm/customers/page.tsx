import { CustomersView } from "@/features/customers/customers-view";

export default function Page() {
  return <CustomersView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
