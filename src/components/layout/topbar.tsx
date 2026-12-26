"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Languages, LogOut, Menu, Monitor, Moon, Shield, Sun } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { NotificationBell } from "@/features/notifications/notification-bell";
import { initials } from "@/lib/format";
import { useI18n, type Locale } from "@/lib/i18n";
import { useSession } from "@/providers/session-provider";

import { CompanySwitcher } from "./company-switcher";
import { GlobalSearch } from "./global-search";
import { findNavItem } from "./nav";

export function Topbar({ onOpenMenu }: { onOpenMenu: () => void }) {
  const pathname = usePathname();
  const { t, locale, setLocale } = useI18n();
  const { theme, setTheme } = useTheme();
  const { user, company, logout } = useSession();
  const crumb = findNavItem(pathname);

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-3 backdrop-blur md:px-4">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onOpenMenu} aria-label="Menu">
        <Menu className="size-5" />
      </Button>
      <CompanySwitcher />
      <Breadcrumb className="ml-2 hidden xl:block">
        <BreadcrumbList>
          {crumb ? (
            <>
              <BreadcrumbItem>{t(crumb.group.label)}</BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>{t(crumb.item.label)}</BreadcrumbPage>
              </BreadcrumbItem>
            </>
          ) : pathname.startsWith("/account") ? (
            <BreadcrumbItem>
              <BreadcrumbPage>{t("nav.accountSecurity")}</BreadcrumbPage>
            </BreadcrumbItem>
          ) : null}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="ml-auto flex items-center gap-1.5">
        <GlobalSearch />
        {company && !user.mustChangePassword && <NotificationBell key={company.id} />}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("topbar.theme")}>
              <Sun className="size-4 dark:hidden" />
              <Moon className="hidden size-4 dark:block" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{t("topbar.theme")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={theme ?? "system"} onValueChange={setTheme}>
              <DropdownMenuRadioItem value="light"><Sun className="size-4" />{t("topbar.light")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="dark"><Moon className="size-4" />{t("topbar.dark")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="system"><Monitor className="size-4" />{t("topbar.system")}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={t("topbar.language")}>
              <Languages className="size-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuRadioGroup value={locale} onValueChange={(v) => setLocale(v as Locale)}>
              <DropdownMenuRadioItem value="vi">Tiếng Việt</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="en">English</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="h-9 gap-2 px-1.5" data-testid="user-menu">
              <Avatar className="size-7">
                <AvatarFallback className="text-xs">{initials(user.fullName)}</AvatarFallback>
              </Avatar>
              <span className="hidden max-w-32 truncate text-sm md:inline">{user.fullName}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel className="font-normal">
              <div className="truncate font-medium">{user.fullName}</div>
              <div className="truncate text-xs text-muted-foreground">{user.email}</div>
              {user.superAdmin && <Badge className="mt-1">{t("topbar.superAdmin")}</Badge>}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/account/security"><Shield className="size-4" />{t("topbar.profile")}</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void logout()} data-testid="logout">
              <LogOut className="size-4" />{t("topbar.logout")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
