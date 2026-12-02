"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useSession } from "@/providers/session-provider";

import { findNavItem, navGroups, type NavItem } from "./nav";

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const { can, canAnyScope, user } = useSession();

  const visible = (item: NavItem) => {
    if (item.superAdminOnly) return user.superAdmin;
    const perms = item.anyPermission ?? (item.permission ? [item.permission] : []);
    if (perms.length === 0) return true;
    return perms.some((perm) => (item.anyScope ? canAnyScope(perm) : can(perm)));
  };

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-sidebar-border px-4">
        <div className="flex size-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground">
          E
        </div>
        <div className="leading-tight">
          <div className="text-sm font-semibold">{t("app.name")}</div>
          <div className="text-xs text-muted-foreground">{t("app.tagline")}</div>
        </div>
      </div>
      <ScrollArea className="flex-1">
        <nav className="flex flex-col gap-4 p-3" aria-label="Main">
          {navGroups.map((group) => {
            if (group.plannedPhase) {
              return (
                <Tooltip key={group.id}>
                  <TooltipTrigger asChild>
                    <div
                      className="flex cursor-not-allowed items-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground/70"
                      aria-disabled="true"
                    >
                      <group.icon className="size-4" />
                      <span className="flex-1 truncate">{t(group.label)}</span>
                      <Badge variant="outline" className="h-5 gap-1 px-1.5 text-[10px] font-normal">
                        <Lock className="size-3" />P{group.plannedPhase}
                      </Badge>
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    {t("nav.notYet", { phase: t("common.comingInPhase", { phase: group.plannedPhase }) })}
                  </TooltipContent>
                </Tooltip>
              );
            }
            const items = group.items.filter(visible);
            if (items.length === 0) return null;
            return (
              <div key={group.id}>
                <div className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t(group.label)}
                </div>
                <ul className="flex flex-col gap-0.5">
                  {items.map((item) => {
                    const active = findNavItem(pathname)?.item.href === item.href;
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={onNavigate}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                            active
                              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                              : "hover:bg-sidebar-accent/60",
                          )}
                        >
                          <item.icon className="size-4" />
                          <span className="truncate">{t(item.label)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>
      </ScrollArea>
    </div>
  );
}
