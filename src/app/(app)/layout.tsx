import { AppShell } from "@/components/layout/app-shell";

/**
 * Everything under (app) is gated client-side by the API session (HttpOnly cookie issued by Spring Boot),
 * so its pages render inside the session boundary and cannot produce a meaningful static shell.
 * Opt only this subtree out of instant-navigation validation; /login and the root keep validating.
 */
export const instant = false;

export default function AuthenticatedLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
