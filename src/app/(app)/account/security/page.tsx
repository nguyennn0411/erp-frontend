import { AccountSecurity } from "@/features/account/account-security";

export default function AccountSecurityPage() {
  return <AccountSecurity />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
