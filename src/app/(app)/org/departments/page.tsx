import { DepartmentsView } from "@/features/org/departments-view";

export default function Page() {
  return <DepartmentsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
