import { AuditView } from "@/features/audit/audit-view";

export default function AuditLogsPage() {
  return <AuditView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
