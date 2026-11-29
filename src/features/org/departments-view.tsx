"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Branch, Department, OrgChart, OrgNode, Page } from "@/types/api";

import { EnumSelect, IdSelect, StatusBadge, useDepartments, useMemberOptions } from "../hr/shared";

export const departmentSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{1,50}$/),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(1000).optional(),
  parentId: z.string().nullable(),
  branchId: z.string().nullable(),
  managerUserId: z.string().nullable(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});
type Values = z.infer<typeof departmentSchema>;

function DepartmentDialog({ dept, open, onOpenChange, all }: {
  dept: Department | null; open: boolean; onOpenChange: (o: boolean) => void; all: Department[];
}) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { canAnyScope } = useSession();
  const members = useMemberOptions();
  const branches = useQuery({
    queryKey: key("branches", "options"),
    queryFn: () => api.get<Page<Branch>>("/api/v1/branches", { query: { size: 100 } }),
    enabled: canAnyScope("branch:read"),
  });
  const form = useForm<Values>({
    resolver: zodResolver(departmentSchema),
    values: dept
      ? { code: dept.code, name: dept.name, description: dept.description ?? "", parentId: dept.parentId, branchId: dept.branchId, managerUserId: dept.managerUserId, status: dept.status }
      : { code: "", name: "", description: "", parentId: null, branchId: null, managerUserId: null, status: "ACTIVE" },
  });
  const save = useMutation({
    mutationFn: (v: Values) => dept
      ? api.put<Department>(`/api/v1/departments/${dept.id}`, { ...v, version: dept.version })
      : api.post<Department>("/api/v1/departments", v),
    onSuccess: () => {
      toast.success(dept ? t("common.saved") : t("common.created"));
      void qc.invalidateQueries({ queryKey: key("departments") });
      void qc.invalidateQueries({ queryKey: key("org-chart") });
      onOpenChange(false);
    },
    onError: (e) => { if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic)); },
  });
  const e = form.formState.errors;
  const managerOptions = (members.data?.items ?? []).map((m) => ({ id: m.userId, label: `${m.fullName} (${m.email})` }));
  if (dept?.managerUserId && !managerOptions.some((o) => o.id === dept.managerUserId)) {
    managerOptions.push({ id: dept.managerUserId, label: dept.managerName ?? dept.managerUserId });
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{dept ? t("org.editDepartment") : t("org.addDepartment")}</DialogTitle></DialogHeader>
        <form id="dept-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="d-code" label={t("common.code")} error={e.code && t("validation.code")} {...form.register("code")} />
            <TextField id="d-name" label={t("common.name")} error={e.name && t("validation.required")} {...form.register("name")} />
            <IdSelect id="d-parent" label={t("org.parent")} noneLabel={t("org.none")} value={form.watch("parentId")}
              onChange={(v) => form.setValue("parentId", v, { shouldDirty: true })}
              options={all.filter((d) => d.id !== dept?.id).map((d) => ({ id: d.id, label: `${d.code} · ${d.name}` }))} />
            <IdSelect id="d-manager" label={t("org.manager")} noneLabel={t("org.none")} value={form.watch("managerUserId")}
              onChange={(v) => form.setValue("managerUserId", v, { shouldDirty: true })} options={managerOptions} />
            <IdSelect id="d-branch" label={t("org.branch")} noneLabel={t("org.none")} value={form.watch("branchId")}
              onChange={(v) => form.setValue("branchId", v, { shouldDirty: true })}
              options={(branches.data?.items ?? []).map((b) => ({ id: b.id, label: `${b.code} · ${b.name}` }))} />
            <TextField id="d-desc" label={t("org.description")} {...form.register("description")} />
            <EnumSelect id="d-status" label={t("common.status")} value={form.watch("status")} values={["ACTIVE", "INACTIVE"] as const}
              labelOf={(s) => (s === "ACTIVE" ? t("common.active") : t("common.inactive"))}
              onChange={(v) => form.setValue("status", v, { shouldDirty: true })} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="dept-form" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type TreeNode<T> = T & { children: TreeNode<T>[] };

export function buildTree<T extends { id: string; parentId: string | null }>(items: T[]): TreeNode<T>[] {
  const map = new Map<string, TreeNode<T>>();
  items.forEach((i) => map.set(i.id, { ...i, children: [] }));
  const roots: TreeNode<T>[] = [];
  map.forEach((n) => {
    const parent = n.parentId ? map.get(n.parentId) : undefined;
    if (parent) parent.children.push(n);
    else roots.push(n);
  });
  return roots;
}

export function DepartmentsView() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const list = useDepartments();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Department | null>(null);
  const [open, setOpen] = useState(false);
  const all = useMemo(() => list.data ?? [], [list.data]);
  const filtered = q.trim() ? all.filter((d) => (d.name + d.code).toLowerCase().includes(q.trim().toLowerCase())) : null;
  const tree = useMemo(() => buildTree(all), [all]);

  const remove = async (d: Department) => {
    try {
      await api.delete(`/api/v1/departments/${d.id}`);
      toast.success(t("common.deleted"));
      await qc.invalidateQueries({ queryKey: key("departments") });
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };

  const Row = ({ d, depth }: { d: Department; depth: number }) => (
    <div className="flex items-center gap-3 border-b px-3 py-2 last:border-0" data-testid="department-row" style={{ paddingLeft: 12 + depth * 20 }}>
      {depth > 0 && <ChevronRight className="size-3.5 text-muted-foreground" />}
      <span className="font-mono text-xs text-muted-foreground">{d.code}</span>
      <span className="flex-1 font-medium">{d.name}</span>
      <span className="hidden text-sm text-muted-foreground sm:inline">{d.managerName ?? "—"}</span>
      <StatusBadge status={d.status}>{d.status === "ACTIVE" ? t("common.active") : t("common.inactive")}</StatusBadge>
      {can("department:update") && (
        <Button variant="ghost" size="icon" aria-label={t("common.edit")} onClick={() => { setEditing(d); setOpen(true); }}><Pencil className="size-4" /></Button>
      )}
      {can("department:delete") && (
        <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
          title={t("common.delete")} description={t("org.deleteDepartment", { name: d.name })} onConfirm={() => remove(d)} />
      )}
    </div>
  );

  const renderTree = (nodes: TreeNode<Department>[], depth: number): React.ReactNode =>
    nodes.map((n) => <div key={n.id}><Row d={n} depth={depth} />{renderTree(n.children, depth + 1)}</div>);

  return (
    <div>
      <PageHeader title={t("org.departmentsTitle")} description={t("org.departmentsSubtitle")}
        actions={can("department:create") && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />{t("org.addDepartment")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="border-b p-3">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" aria-label={t("common.search")} />
        </div>
        {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} />
          : all.length === 0 ? <EmptyState title={t("org.emptyDepartments")} />
          : filtered ? filtered.map((d) => <Row key={d.id} d={d} depth={0} />) : renderTree(tree, 0)}
      </Card>
      <DepartmentDialog dept={editing} open={open} onOpenChange={setOpen} all={all} />
    </div>
  );
}

function ChartNode({ node }: { node: TreeNode<OrgNode> }) {
  const { t } = useI18n();
  return (
    <li className="relative">
      <div className="inline-flex min-w-48 flex-col rounded-lg border bg-card p-3 shadow-xs" data-testid="org-node">
        <span className="font-medium">{node.name}</span>
        <span className="text-xs text-muted-foreground">{node.code} · {node.managerName ?? t("org.none")}</span>
        <span className="mt-1 inline-flex items-center gap-1 text-xs"><Users className="size-3" />{t("org.headcount", { count: node.headcount })}</span>
      </div>
      {node.children.length > 0 && (
        <ul className="mt-3 ml-6 space-y-3 border-l pl-6">
          {node.children.map((c) => <ChartNode key={c.id} node={c} />)}
        </ul>
      )}
    </li>
  );
}

export function OrgChartView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const chart = useQuery({ queryKey: key("org-chart"), queryFn: () => api.get<OrgChart>("/api/v1/org-chart") });
  const tree = useMemo(() => buildTree(chart.data?.departments ?? []), [chart.data]);
  return (
    <div>
      <PageHeader title={t("org.chartTitle")} description={t("org.chartSubtitle")} />
      {chart.isPending ? <TableSkeleton /> : chart.error ? <ErrorState error={chart.error} onRetry={() => chart.refetch()} /> : (
        <Card>
          <CardContent className="space-y-4 overflow-x-auto">
            <div className="flex gap-6 text-sm">
              <span>{t("org.total")}: <b>{chart.data.totalHeadcount}</b></span>
              <span>{t("org.unassigned")}: <b>{chart.data.unassignedHeadcount}</b></span>
            </div>
            {tree.length === 0 ? <EmptyState title={t("org.emptyDepartments")} /> : (
              <ul className="space-y-3">{tree.map((n) => <ChartNode key={n.id} node={n} />)}</ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
