import { Suspense } from "react";

import { TableSkeleton } from "@/components/common/states";
import { StoresView } from "@/features/stores/stores-view";

type Props = { searchParams: Promise<{ error?: string }> };

async function WithQuery({ searchParams }: Props) {
  const { error } = await searchParams;
  return <StoresView error={error} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <WithQuery {...props} />
    </Suspense>
  );
}

export const instant = false;
