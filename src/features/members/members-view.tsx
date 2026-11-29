"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal, Plus, ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Member, Page } from "@/types/api";

import { AddMemberDialog, EditRolesDialog, useRoles } from "./member-dialogs";

const helper = columnHelper<Member>();

export function MembersView({ initialQuery = "" }: { initialQuery?: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const { can, user } = useSession();
  const queryClient = useQueryClient();
  const roles = useRoles();
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState("ALL");
  const [roleId, setRoleId] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "fullName", dir: "asc" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);
  const query = useDebounce(q, 300);

  const list = useQuery({
    queryKey: key("members", { query, status, roleId, page, sort }),
    queryFn: () => api.get<Page<Member>>("/api/v1/members", {
      query: { q: query, status: status === "ALL" ? undefined : status, roleId: roleId === "ALL" ? undefined : roleId, page, size: 20, sort: sortParam(sort) },
    }),
    placeholderData: keepPreviousData,
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: key("members") });
    void queryClient.invalidateQueries({ queryKey: key("dashboard") });
  };

  const setMemberStatus = async (m: Member, next: Member["status"]) => {
    await api.patch(`/api/v1/members/${m.id}`, { jobTitle: m.jobTitle, status: next, version: m.version });
  };

  const changeStatus = async (m: Member, next: Member["status"]) => {
    try {
      await setMemberStatus(m, next);
      toast.success(t("common.saved"));
      refresh();
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };

  const bulk = async (next: Member["status"]) => {
    const targets = (list.data?.items ?? []).filter((m) => selected.has(m.id) && m.status !== next && m.userId !== user.id);
    const results = await Promise.allSettled(targets.map((m) => setMemberStatus(m, next)));
    const failed = results.filter((r) => r.status === "rejected") as PromiseRejectedResult[];
    if (failed.length === 0) toast.success(t("common.saved"));
    else toast.error(`${failed.length}/${targets.length}: ${errorMessage(failed[0]!.reason, tDynamic)}`);
    setSelected(new Set());
    refresh();
  };

  const remove = async (m: Member) => {
    try {
      await api.delete(`/api/v1/members/${m.id}`);
      toast.success(t("common.deleted"));
      refresh();
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };

  const columns = useMemo(() => helper.columns([
    helper.accessor("fullName", {
      header: t("members.fullName"),
      cell: ({ row }) => (
        <div className="min-w-40">
          <div className="font-medium">{row.original.fullName}{row.original.userId === user.id && <Badge variant="outline" className="ml-2">{t("members.you")}</Badge>}</div>
          <div className="text-xs text-muted-foreground">{row.original.email}</div>
        </div>
      ),
    }),
    helper.accessor("jobTitle", { header: t("members.jobTitle"), cell: (c) => c.getValue() ?? "—" }),
    helper.display({
      id: "roles",
      header: t("members.roles"),
      cell: ({ row }) => (
        <div className="flex max-w-64 flex-wrap gap-1">
          {row.original.roles.map((r) => (
            <Badge key={r.id} variant="secondary">{r.roleName}{r.scopeType === "BRANCH" ? " · " + t("members.scopeBranch") : r.scopeType === "DEPARTMENT" ? " · " + t("members.scopeDepartment") : r.scopeType === "PROJECT" ? " · " + t("members.scopeProject") : r.scopeType === "STORE" ? " · " + t("members.scopeStore") : ""}</Badge>
          ))}
        </div>
      ),
    }),
    helper.accessor("mfaEnabled", {
      header: t("members.mfa"),
      cell: (c) => c.getValue() ? <ShieldCheck className="size-4 text-emerald-600" aria-label={t("account.mfaEnabled")} /> : <ShieldOff className="size-4 text-muted-foreground" aria-label={t("account.mfaDisabled")} />,
    }),
    helper.accessor("status", {
      header: t("common.status"),
      cell: (c) => <Badge variant={c.getValue() === "ACTIVE" ? "default" : "destructive"}>{c.getValue() === "ACTIVE" ? t("common.active") : t("common.suspended")}</Badge>,
    }),
    helper.accessor("joinedAt", { header: t("members.joinedAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
    helper.display({
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const m = row.original;
        const self = m.userId === user.id;
        if (!can("member:update") && !can("member:delete")) return null;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("common.actions")}><MoreHorizontal className="size-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {can("member:update") && <DropdownMenuItem onSelect={() => setEditing(m)}>{t("members.editRoles")}</DropdownMenuItem>}
              {can("member:update") && !self && (m.status === "ACTIVE"
                ? <DropdownMenuItem onSelect={() => void changeStatus(m, "SUSPENDED")}>{t("members.suspend")}</DropdownMenuItem>
                : <DropdownMenuItem onSelect={() => void changeStatus(m, "ACTIVE")}>{t("members.activate")}</DropdownMenuItem>)}
              {can("member:delete") && !self && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setRemoving(m)}>{t("members.remove")}</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [t, locale, user.id, can]);

  return (
    <div>
      <PageHeader title={t("members.title")} description={t("members.subtitle")}
        actions={can("member:create") && <Button onClick={() => setAdding(true)}><Plus className="size-4" />{t("members.add")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 lg:flex-row lg:items-center">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="lg:max-w-xs" aria-label={t("common.search")} />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="lg:w-40" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              <SelectItem value="ACTIVE">{t("common.active")}</SelectItem>
              <SelectItem value="SUSPENDED">{t("common.suspended")}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={roleId} onValueChange={(v) => { setRoleId(v); setPage(0); }}>
            <SelectTrigger className="lg:w-52" aria-label={t("members.filterRole")}><SelectValue placeholder={t("members.filterRole")} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("members.filterRole")}: {t("common.all")}</SelectItem>
              {(roles.data ?? []).map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {selected.size > 0 && can("member:update") && (
            <div className="flex items-center gap-2 lg:ml-auto">
              <span className="text-sm text-muted-foreground">{t("members.selected", { count: selected.size })}</span>
              <Button size="sm" variant="outline" onClick={() => void bulk("SUSPENDED")}>{t("members.bulkSuspend")}</Button>
              <Button size="sm" variant="outline" onClick={() => void bulk("ACTIVE")}>{t("members.bulkActivate")}</Button>
            </div>
          )}
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(m) => m.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("members.empty")} sortable={["fullName", "status", "joinedAt"]}
          sort={sort} onSortChange={setSort} selectable={can("member:update")} selected={selected} onSelectedChange={setSelected}
          rowTestId="member-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <AddMemberDialog open={adding} onOpenChange={setAdding} />
      <EditRolesDialog member={editing} onClose={() => setEditing(null)} />
      {removing && (
        <ConfirmDialogOpen
          title={t("members.remove")}
          description={t("members.removeConfirm", { name: removing.fullName })}
          onConfirm={async () => { await remove(removing); setRemoving(null); }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
}

/** Controlled confirmation opened from a dropdown item. */
function ConfirmDialogOpen(props: { title: string; description: string; onConfirm: () => Promise<void>; onCancel: () => void }) {
  return (
    <ConfirmDialog
      trigger={<span className="hidden" />}
      title={props.title}
      description={props.description}
      onConfirm={props.onConfirm}
      defaultOpen
      onOpenChange={(o) => { if (!o) props.onCancel(); }}
    />
  );
}
