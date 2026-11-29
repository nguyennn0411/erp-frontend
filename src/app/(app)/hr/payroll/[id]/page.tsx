import { PayrollRunView } from "@/features/payroll/payroll-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PayrollRunView id={id} />;
}

export const instant = false;
