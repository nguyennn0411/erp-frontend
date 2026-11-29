import { PayrollView } from "@/features/payroll/payroll-view";

export default function Page() {
  return <PayrollView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
