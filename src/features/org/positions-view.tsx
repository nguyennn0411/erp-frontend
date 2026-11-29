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
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Page, Position } from "@/types/api";

import { IdSelect, StatusBadge, useDepartments } from "../hr/shared";

const schema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{1,50}$/),
  name: z.string().trim().min(1).max(200),
  level: z.string().regex(/^([1-9]|1[0-9]|20)?$/),
  departmentId: z.string().nullable(),
  description: z.string().max(1000).optional(),
});
type Values = z.infer<typeof schema>;

function PositionDialog({ position, open, onOpenChange }: { position: Position | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const departments = useDepartments();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: position
      ? { code: position.code, name: position.name, level: position.level?.toString() ?? "", departmentId: position.departmentId, description: position.description ?? "" }
      : { code: "", name: "", level: "", departmentId: null, description: "" },
  });
  const save = useMutation({
    mutationFn: (v: Values) => {
      const body = { ...v, level: v.level ? Number(v.level) : null };
      return position ? api.put(`/api/v1/positions/${position.id}`, { ...body, version: position.version }) : api.post("/api/v1/positions", body);
    },
    onSuccess: () => {
      toast.success(position ? t("common.saved") : t("common.created"));
      void qc.invalidateQueries({ queryKey: key("positions") });
      onOpenChange(false);
    },
    onError: (e) => { if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic)); },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{position ? t("org.editPosition") : t("org.addPosition")}</DialogTitle></DialogHeader>
        <form id="pos-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="p-code" label={t("common.code")} error={e.code && t("validation.code")} {...form.register("code")} />
            <TextField id="p-name" label={t("common.name")} error={e.name && t("validation.required")} {...form.register("name")} />
            <TextField id="p-level" label={t("org.level")} inputMode="numeric" error={e.level && "1–20"} {...form.register("level")} />
            <IdSelect id="p-dept" label={t("org.department")} noneLabel={t("org.none")} value={form.watch("departmentId")}
              onChange={(v) => form.setValue("departmentId", v)} options={(departments.data ?? []).map((d) => ({ id: d.id, label: d.name }))} />
            <TextField id="p-desc" label={t("org.description")} {...form.register("description")} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="pos-form" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const helper = columnHelper<Position>();

export function PositionsView() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const departments = useDepartments();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "name", dir: "asc" });
  const [editing, setEditing] = useState<Position | null>(null);
  const [open, setOpen] = useState(false);
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: key("positions", { query, page, sort }),
    queryFn: () => api.get<Page<Position>>("/api/v1/positions", { query: { q: query, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const deptName = useMemo(() => new Map((departments.data ?? []).map((d) => [d.id, d.name])), [departments.data]);
  const columns = useMemo(() => helper.columns([
    helper.accessor("code", { header: t("common.code"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    helper.accessor("name", { header: t("common.name") }),
    helper.accessor("level", { header: t("org.level"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("departmentId", { header: t("org.department"), cell: (c) => (c.getValue() ? deptName.get(c.getValue()!) ?? "—" : "—") }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{c.getValue() === "ACTIVE" ? t("common.active") : t("common.inactive")}</StatusBadge> }),
    helper.display({
      id: "actions", header: t("common.actions"),
      cell: ({ row }) => (
        <div className="flex gap-1">
          {can("position:update") && <Button variant="ghost" size="icon" aria-label={t("common.edit")} onClick={() => { setEditing(row.original); setOpen(true); }}><Pencil className="size-4" /></Button>}
          {can("position:delete") && (
            <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
              title={t("common.delete")} description={t("org.deletePosition", { name: row.original.name })}
              onConfirm={async () => {
                try { await api.delete(`/api/v1/positions/${row.original.id}`); toast.success(t("common.deleted")); await qc.invalidateQueries({ queryKey: key("positions") }); }
                catch (e) { toast.error(errorMessage(e, tDynamic)); }
              }} />
          )}
        </div>
      ),
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [t, deptName]);
  return (
    <div>
      <PageHeader title={t("org.positionsTitle")} description={t("org.positionsSubtitle")}
        actions={can("position:create") && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />{t("org.addPosition")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="border-b p-3">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(p) => p.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("org.emptyPositions")} sortable={["code", "name", "level"]} sort={sort} onSortChange={setSort} />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <PositionDialog position={editing} open={open} onOpenChange={setOpen} />
    </div>
  );
}
