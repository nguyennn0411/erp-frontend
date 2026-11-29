"use client";

import { Building2, Check, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/providers/session-provider";

export function CompanySwitcher() {
  const { t } = useI18n();
  const { companies, company, switchCompany } = useSession();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="max-w-56 justify-between gap-2" data-testid="company-switcher">
          <Building2 className="size-4 shrink-0" />
          <span className="truncate">{company?.name ?? t("topbar.noCompany")}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        <DropdownMenuLabel>{t("topbar.switchCompany")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {companies.length === 0 && (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">{t("company.noCompanyTitle")}</div>
        )}
        {companies.map((c) => (
          <DropdownMenuItem key={c.id} onSelect={() => c.id !== company?.id && switchCompany(c.id)}>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-medium">{c.name}</span>
              <span className="truncate text-xs text-muted-foreground">
                {c.code}
                {c.roles.length > 0 ? ` · ${c.roles.join(", ")}` : c.member ? "" : ` · ${t("topbar.superAdmin")}`}
              </span>
            </div>
            {c.id === company?.id && <Check className="size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
