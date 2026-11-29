import { EmployeeDetailView } from "@/features/employees/employees-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmployeeDetailView id={id} />;
}

export const instant = false;
