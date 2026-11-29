import { Suspense } from "react";

import { TableSkeleton } from "@/components/common/states";
import { BranchesView } from "@/features/company/branches-view";

type Props = { searchParams: Promise<{ q?: string }> };

async function WithQuery({ searchParams }: Props) {
  const { q } = await searchParams;
  return <BranchesView initialQuery={q ?? ""} />;
}

export default function BranchesPage(props: Props) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <WithQuery {...props} />
    </Suspense>
  );
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
