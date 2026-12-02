import { DocumentsView } from "@/features/inventory/documents-view";

export default function Page() {
  return <DocumentsView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
