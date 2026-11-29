import { Suspense } from "react";

import { TableSkeleton } from "@/components/common/states";
import { StoreDetailView } from "@/features/stores/stores-view";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ connected?: string; error?: string }> };

async function WithParams({ params, searchParams }: Props) {
  const { id } = await params;
  const { connected, error } = await searchParams;
  return <StoreDetailView id={id} connected={connected === "1"} error={error} />;
}

export default function Page(props: Props) {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <WithParams {...props} />
    </Suspense>
  );
}

export const instant = false;
