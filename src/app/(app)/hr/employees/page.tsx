import { EmployeesView } from "@/features/employees/employees-view";

export default function Page() {
  return <EmployeesView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
