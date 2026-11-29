"use client";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Building, KeyRound, Search, User } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Branch, Member, Page, Role } from "@/types/api";

import { navGroups } from "./nav";

/** Ctrl+K command palette searching real data of the active company (permission-aware). */
export function GlobalSearch() {
  const { t } = useI18n();
  const router = useRouter();
  const key = useCompanyKey();
  const { can, canAnyScope, company, user } = useSession();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const query = useDebounce(q.trim(), 250);
  const enabled = open && query.length >= 2 && !!company;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const members = useQuery({
    queryKey: key("search", "members", query),
    queryFn: () => api.get<Page<Member>>("/api/v1/members", { query: { q: query, size: 5 } }),
    enabled: enabled && can("member:read"),
  });
  const branches = useQuery({
    queryKey: key("search", "branches", query),
    queryFn: () => api.get<Page<Branch>>("/api/v1/branches", { query: { q: query, size: 5 } }),
    enabled: enabled && canAnyScope("branch:read"),
  });
  const roles = useQuery({
    queryKey: key("roles"),
    queryFn: () => api.get<Role[]>("/api/v1/roles"),
    enabled: enabled && can("role:read"),
  });

  const lower = query.toLowerCase();
  const pages = navGroups
    .flatMap((g) => g.items)
    .filter((i) => (i.superAdminOnly ? user.superAdmin : true))
    .filter((i) => t(i.label).toLowerCase().includes(lower));
  const matchedRoles = (roles.data ?? []).filter(
    (r) => r.name.toLowerCase().includes(lower) || r.code.toLowerCase().includes(lower),
  );

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="hidden w-64 justify-start gap-2 text-muted-foreground md:flex"
        onClick={() => setOpen(true)}
      >
        <Search className="size-4" />
        <span className="flex-1 text-left">{t("topbar.searchHint")}</span>
      </Button>
      <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setOpen(true)} aria-label={t("common.search")}>
        <Search className="size-4" />
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title={t("search.title")} description={t("search.placeholder")}>
        <Command shouldFilter={false}>
        <CommandInput placeholder={t("search.placeholder")} value={q} onValueChange={setQ} />
        <CommandList>
          {query.length < 2 ? (
            <CommandEmpty>{t("search.minChars")}</CommandEmpty>
          ) : (
            <CommandEmpty>{t("search.empty")}</CommandEmpty>
          )}
          {query.length >= 2 && pages.length > 0 && (
            <CommandGroup heading={t("search.pages")}>
              {pages.map((p) => (
                <CommandItem key={p.href} value={`page-${p.href}`} onSelect={() => go(p.href)}>
                  <p.icon className="size-4" />
                  {t(p.label)}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {(members.data?.items.length ?? 0) > 0 && (
            <CommandGroup heading={t("search.members")}>
              {members.data!.items.map((m) => (
                <CommandItem key={m.id} value={`member-${m.id}`} onSelect={() => go(`/admin/members?q=${encodeURIComponent(m.email)}`)}>
                  <User className="size-4" />
                  <span className="truncate">{m.fullName}</span>
                  <span className="ml-auto truncate text-xs text-muted-foreground">{m.email}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {(branches.data?.items.length ?? 0) > 0 && (
            <CommandGroup heading={t("search.branches")}>
              {branches.data!.items.map((b) => (
                <CommandItem key={b.id} value={`branch-${b.id}`} onSelect={() => go(`/company/branches?q=${encodeURIComponent(b.code)}`)}>
                  <Building className="size-4" />
                  {b.name}
                  <span className="ml-auto text-xs text-muted-foreground">{b.code}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {query.length >= 2 && matchedRoles.length > 0 && (
            <CommandGroup heading={t("search.roles")}>
              {matchedRoles.slice(0, 5).map((r) => (
                <CommandItem key={r.id} value={`role-${r.id}`} onSelect={() => go("/admin/roles")}>
                  <KeyRound className="size-4" />
                  {r.name}
                  <span className="ml-auto text-xs text-muted-foreground">{r.code}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
        </Command>
      </CommandDialog>
    </>
  );
}
