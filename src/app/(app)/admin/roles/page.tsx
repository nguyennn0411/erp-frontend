import { RolesView } from "@/features/roles/roles-view";

export default function RolesPage() {
  return <RolesView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
