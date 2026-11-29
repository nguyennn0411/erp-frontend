import { Suspense } from "react";

import { TableSkeleton } from "@/components/common/states";
import { MembersView } from "@/features/members/members-view";

type Props = { searchParams: Promise<{ q?: string }> };

async function WithQuery({ searchParams }: Props) {
  const { q } = await searchParams;
  return <MembersView initialQuery={q ?? ""} />;
}

export default function MembersPage(props: Props) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <WithQuery {...props} />
    </Suspense>
  );
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
