"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Branch, Page } from "@/types/api";

export const branchSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{1,50}$/),
  name: z.string().trim().min(1).max(200),
  address: z.string().max(500).optional(),
  phone: z.string().max(50).optional(),
  email: z.email().max(320).optional().or(z.literal("")),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});
type Values = z.infer<typeof branchSchema>;

function BranchDialog({ branch, open, onOpenChange }: { branch: Branch | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const queryClient = useQueryClient();
  const form = useForm<Values>({
    resolver: zodResolver(branchSchema),
    values: branch
      ? { code: branch.code, name: branch.name, address: branch.address ?? "", phone: branch.phone ?? "", email: branch.email ?? "", status: branch.status }
      : { code: "", name: "", address: "", phone: "", email: "", status: "ACTIVE" },
  });
  const save = useMutation({
    mutationFn: (v: Values) => {
      const body = { ...v, email: v.email || null };
      return branch ? api.put<Branch>(`/api/v1/branches/${branch.id}`, { ...body, version: branch.version }) : api.post<Branch>("/api/v1/branches", body);
    },
    onSuccess: () => {
      toast.success(branch ? t("common.saved") : t("common.created"));
      void queryClient.invalidateQueries({ queryKey: key("branches") });
      onOpenChange(false);
    },
    onError: (e) => {
      if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic));
    },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{branch ? t("branches.editTitle") : t("branches.createTitle")}</DialogTitle></DialogHeader>
        <form id="branch-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="b-code" label={t("common.code")} error={e.code && t("validation.code")} {...form.register("code")} />
            <TextField id="b-name" label={t("common.name")} error={e.name && t("validation.required")} {...form.register("name")} />
            <TextField id="b-address" label={t("common.address")} {...form.register("address")} />
            <TextField id="b-phone" label={t("common.phone")} {...form.register("phone")} />
            <TextField id="b-email" type="email" label={t("common.email")} error={e.email && t("validation.email")} {...form.register("email")} />
            <Field>
              <FieldLabel>{t("common.status")}</FieldLabel>
              <Select value={form.watch("status")} onValueChange={(v) => form.setValue("status", v as Values["status"], { shouldDirty: true })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">{t("common.active")}</SelectItem>
                  <SelectItem value="INACTIVE">{t("common.inactive")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="branch-form" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const helper = columnHelper<Branch>();

export function BranchesView({ initialQuery = "" }: { initialQuery?: string }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const { can, access } = useSession();
  const queryClient = useQueryClient();
  const [q, setQ] = useState(initialQuery);
  const [status, setStatus] = useState<string>("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "code", dir: "asc" });
  const [editing, setEditing] = useState<Branch | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const query = useDebounce(q, 300);

  const list = useQuery({
    queryKey: key("branches", { query, status, page, sort }),
    queryFn: () => api.get<Page<Branch>>("/api/v1/branches", {
      query: { q: query, status: status === "ALL" ? undefined : status, page, size: 20, sort: sortParam(sort) },
    }),
    placeholderData: keepPreviousData,
  });

  const canEditBranch = (id: string) =>
    can("branch:update") || (access?.scopedGrants ?? []).some((g) => g.scopeId === id && (g.permission === "branch:update" || g.permission === "branch:manage"));

  const remove = async (b: Branch) => {
    try {
      await api.delete(`/api/v1/branches/${b.id}`);
      toast.success(t("common.deleted"));
      await queryClient.invalidateQueries({ queryKey: key("branches") });
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };

  const columns = useMemo(() => helper.columns([
    helper.accessor("code", { header: t("common.code"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    helper.accessor("name", { header: t("common.name") }),
    helper.accessor("address", { header: t("common.address"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("phone", { header: t("common.phone"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("status", {
      header: t("common.status"),
      cell: (c) => <Badge variant={c.getValue() === "ACTIVE" ? "default" : "secondary"}>{c.getValue() === "ACTIVE" ? t("common.active") : t("common.inactive")}</Badge>,
    }),
    helper.display({
      id: "actions",
      header: t("common.actions"),
      cell: ({ row }) => (
        <div className="flex gap-1">
          {canEditBranch(row.original.id) && (
            <Button variant="ghost" size="icon" aria-label={t("common.edit")} onClick={() => { setEditing(row.original); setDialogOpen(true); }}>
              <Pencil className="size-4" />
            </Button>
          )}
          {can("branch:delete") && (
            <ConfirmDialog
              trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
              title={t("common.delete")}
              description={t("branches.deleteConfirm", { name: row.original.name })}
              onConfirm={() => remove(row.original)}
            />
          )}
        </div>
      ),
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [t, access]);

  return (
    <div>
      <PageHeader
        title={t("branches.title")}
        description={t("branches.subtitle")}
        actions={can("branch:create") && (
          <Button onClick={() => { setEditing(null); setDialogOpen(true); }}><Plus className="size-4" />{t("branches.add")}</Button>
        )}
      />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="sm:w-44" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              <SelectItem value="ACTIVE">{t("common.active")}</SelectItem>
              <SelectItem value="INACTIVE">{t("common.inactive")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(b) => b.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("branches.empty")} sortable={["code", "name", "status"]} sort={sort}
          onSortChange={setSort} rowTestId="branch-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <BranchDialog branch={editing} open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}
