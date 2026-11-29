import { CompanyProfile } from "@/features/company/company-profile";

export default function CompanyProfilePage() {
  return <CompanyProfile />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
