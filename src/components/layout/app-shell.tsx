"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";

import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { SessionProvider, useSession } from "@/providers/session-provider";

import { AppSidebar } from "./app-sidebar";
import { Topbar } from "./topbar";

function ShellSkeleton() {
  return (
    <div className="flex h-dvh">
      <div className="hidden w-64 border-r p-4 lg:block">
        <Skeleton className="mb-6 h-8 w-40" />
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="mb-2 h-6 w-full" />
        ))}
      </div>
      <div className="flex-1 p-6">
        <Skeleton className="mb-4 h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}

/** Routes that stay reachable without an active company / with a pending password change. */
const ACCOUNT_ROUTES = ["/account"];

function Guarded({ children }: { children: ReactNode }) {
  const { user, company, companies, accessError } = useSession();
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
  const onAccountRoute = ACCOUNT_ROUTES.some((r) => pathname.startsWith(r));
  const onPlatformRoute = pathname.startsWith("/platform");

  useEffect(() => {
    if (user.mustChangePassword && !onAccountRoute) router.replace("/account/security");
  }, [user.mustChangePassword, onAccountRoute, router]);

  if (user.mustChangePassword && !onAccountRoute) return null;

  const mfaRequired = accessError instanceof ApiError && accessError.code === "MFA_REQUIRED_BY_COMPANY";
  if (mfaRequired && !onAccountRoute) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-lg border p-6 text-center">
        <ShieldAlert className="mx-auto mb-3 size-10 text-amber-500" />
        <p className="mb-4 font-medium">{t("account.companyRequiresMfa")}</p>
        <a className="text-primary underline" href="/account/security">{t("account.enableMfa")}</a>
      </div>
    );
  }

  if (!company && companies.length === 0 && !onAccountRoute && !onPlatformRoute) {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-lg border p-6 text-center" data-testid="no-company">
        <h2 className="mb-2 text-lg font-semibold">{t("company.noCompanyTitle")}</h2>
        <p className="mb-4 text-sm text-muted-foreground">{t("company.noCompanyText")}</p>
        {user.superAdmin && (
          <a className="text-primary underline" href="/platform/companies">{t("company.createTitle")}</a>
        )}
      </div>
    );
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <SessionProvider fallback={<ShellSkeleton />}>
      <div className="flex h-dvh overflow-hidden">
        <aside className="hidden w-64 shrink-0 border-r lg:block">
          <AppSidebar />
        </aside>
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <AppSidebar onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onOpenMenu={() => setMobileOpen(true)} />
          <main className="flex-1 overflow-y-auto p-4 md:p-6">
            <Guarded>{children}</Guarded>
          </main>
        </div>
      </div>
    </SessionProvider>
  );
}
