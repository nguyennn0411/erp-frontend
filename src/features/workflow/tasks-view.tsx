"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfDepartment, WfStatus, WfTask } from "@/types/api";

import { DEPARTMENTS, TaskCard, useWfProducts, useWfTeam } from "./shared";
import { TaskFormDialog, TaskSheet } from "./task-sheet";

const COLUMNS: WfStatus[] = ["BLOCKED", "TODO", "IN_PROGRESS", "REVISION", "QC_PENDING", "APPROVED"];

export function TasksView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const { can, user } = useSession();
  const team = useWfTeam();
  const products = useWfProducts();
  const [department, setDepartment] = useState<"ALL" | WfDepartment>("ALL");
  const [productId, setProductId] = useState("ALL");
  const [mine, setMine] = useState(false);
  const [overdue, setOverdue] = useState(false);
  const [closed, setClosed] = useState(false);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const query = useDebounce(q, 300);
  const filters = { productId: productId === "ALL" ? undefined : productId, personId: mine ? user?.id : undefined, overdue: (overdue && !closed) || undefined, q: query || undefined,
    status: closed ? "DONE" : undefined };
  // the department filter is applied here so every tab can show its count
  const list = useQuery({ queryKey: key("workflow", "tasks", filters), queryFn: () => api.get<WfTask[]>("/api/v1/workflow/tasks", { query: filters }), placeholderData: keepPreviousData });
  const all = list.data ?? [];
  const shown = department === "ALL" ? all : all.filter((x) => x.department === department);
  return (
    <div>
      <PageHeader title={t("wf.tasksTitle")} description={t("wf.tasksSubtitle")}
        actions={can("workflow:manage") && <Button onClick={() => setCreating(true)} data-testid="new-wf-task"><Plus className="size-4" />{t("wf.newTask")}</Button>} />
      {team.data && !team.data.me && <p className="mb-3 text-sm text-muted-foreground">{t("wf.notInTeam")}</p>}
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={t("wf.department")}>
        {(["ALL", ...DEPARTMENTS] as const).map((d) => (
          <Button key={d} size="sm" aria-pressed={department === d} variant={department === d ? "default" : "outline"} onClick={() => setDepartment(d)}>
            {d === "ALL" ? t("wf.allDepartments") : t(`wf.departments.${d}`)} <span className="tabular-nums opacity-70">{d === "ALL" ? all.length : all.filter((x) => x.department === d).length}</span>
          </Button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Input className="sm:max-w-56" placeholder={t("common.searchPlaceholder")} aria-label={t("common.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <Select value={productId} onValueChange={setProductId}>
          <SelectTrigger className="w-52" aria-label={t("wf.product")}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="ALL">{t("wf.allProducts")}</SelectItem>{(products.data ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.code}</SelectItem>)}</SelectContent>
        </Select>
        {([["mine", mine, setMine], ["overdueOnly", overdue, setOverdue], ["closed", closed, setClosed]] as const).map(([id, value, change]) => (
          <div key={id} className="flex items-center gap-2"><Switch id={`wf-${id}`} checked={value} onCheckedChange={change} /><Label htmlFor={`wf-${id}`}>{t(`wf.${id}`)}</Label></div>
        ))}
      </div>
      {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} />
        : closed ? (
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{shown.length === 0 ? <p className="text-sm text-muted-foreground">{t("wf.noTasks")}</p> : shown.map((x) => <TaskCard key={x.id} task={x} onOpen={setOpen} showStatus />)}</div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-3" data-testid="wf-board">
            {COLUMNS.map((s) => {
              const cards = shown.filter((x) => x.status === s);
              return (
                <section key={s} className="min-w-44 flex-1 rounded-lg bg-muted/40 p-2" aria-label={t(`wf.statuses.${s}`)} data-status={s}>
                  <h2 className="mb-2 flex justify-between px-1 text-sm font-medium"><span>{t(`wf.statuses.${s}`)}</span><span className="tabular-nums text-muted-foreground">{cards.length}</span></h2>
                  <div className="space-y-2">{cards.length === 0 ? <p className="px-1 py-3 text-xs text-muted-foreground">{t("wf.noTasks")}</p> : cards.map((x) => <TaskCard key={x.id} task={x} onOpen={setOpen} />)}</div>
                </section>
              );
            })}
          </div>
        )}
      <TaskSheet taskId={open} onClose={() => setOpen(null)} onOpen={setOpen} />
      {creating && <TaskFormDialog productId={productId === "ALL" ? undefined : productId} onClose={() => setCreating(false)} onSaved={(id) => { setCreating(false); setOpen(id); }} />}
    </div>
  );
}
