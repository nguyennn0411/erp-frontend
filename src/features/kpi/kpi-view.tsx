"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, Pencil, Plus, Trash2, TrendingUp } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Pagination } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { KpiCheckIn, KpiGoal, KpiScoreRow, KpiStatus, MyKpi, Page } from "@/types/api";

import { currentQuarter, EnumSelect, IdSelect, StatusBadge, useEmployeeOptions } from "../hr/shared";

const PERIOD = /^\d{4}(-(Q[1-4]|0[1-9]|1[0-2]))?$/;

function GoalDialog({ goal, open, onOpenChange, period }: { goal: KpiGoal | null; open: boolean; onOpenChange: (o: boolean) => void; period: string }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const employees = useEmployeeOptions("kpi:create");
  const [shown, setShown] = useState<string | null>(null);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [p, setP] = useState(period);
  const [title, setTitle] = useState("");
  const [unit, setUnit] = useState("");
  const [target, setTarget] = useState("");
  const [weight, setWeight] = useState("");
  const [direction, setDirection] = useState<KpiGoal["direction"]>("HIGHER_IS_BETTER");
  const [status, setStatus] = useState<KpiStatus>("ACTIVE");
  const marker = open ? (goal?.id ?? "new") : null;
  if (marker !== shown) {
    setShown(marker);
    setEmployeeId(goal?.employeeId ?? null); setP(goal?.period ?? period); setTitle(goal?.title ?? ""); setUnit(goal?.unit ?? "");
    setTarget(goal ? String(goal.target) : ""); setWeight(goal ? String(goal.weight) : ""); setDirection(goal?.direction ?? "HIGHER_IS_BETTER");
    setStatus(goal?.status ?? "ACTIVE");
  }
  const valid = employeeId && PERIOD.test(p) && title.trim() && Number(target) > 0 && Number(weight) > 0 && Number(weight) <= 100;
  const save = useMutation({
    mutationFn: () => {
      const body = { employeeId, period: p, title, unit: unit || null, target, weight, direction, status };
      return goal ? api.put(`/api/v1/kpi/goals/${goal.id}`, { ...body, version: goal.version }) : api.post("/api/v1/kpi/goals", body);
    },
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("kpi") }); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{goal ? t("kpi.edit") : t("kpi.add")}</DialogTitle></DialogHeader>
        <FieldGroup className="grid gap-3 sm:grid-cols-2">
          <IdSelect id="k-emp" label={t("attendance.employee")} value={employeeId} onChange={setEmployeeId} disabled={!!goal}
            options={(employees.data?.items ?? []).map((e) => ({ id: e.id, label: `${e.code} · ${e.fullName}` }))} />
          <TextField id="k-period" label={t("kpi.period")} hint={t("kpi.periodHint")} value={p} onChange={(e) => setP(e.target.value)}
            error={p && !PERIOD.test(p) ? t("errors.INVALID_PERIOD") : undefined} />
          <TextField id="k-title" label={t("kpi.goal")} value={title} onChange={(e) => setTitle(e.target.value)} />
          <TextField id="k-unit" label={t("kpi.unit")} value={unit} onChange={(e) => setUnit(e.target.value)} />
          <TextField id="k-target" inputMode="decimal" label={t("kpi.target")} value={target} onChange={(e) => setTarget(e.target.value)} />
          <TextField id="k-weight" inputMode="decimal" label={t("kpi.weight")} value={weight} onChange={(e) => setWeight(e.target.value)} />
          <EnumSelect id="k-dir" label={t("kpi.direction")} value={direction} values={["HIGHER_IS_BETTER", "LOWER_IS_BETTER"] as const}
            labelOf={(v) => t(`kpi.directions.${v}`)} onChange={setDirection} />
          <EnumSelect id="k-status" label={t("common.status")} value={status} values={["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const}
            labelOf={(v) => t(`kpi.statuses.${v}`)} onChange={setStatus} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CheckInDialog({ goal, onClose }: { goal: KpiGoal | null; onClose: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const history = useQuery({
    queryKey: key("kpi", "history", goal?.id),
    queryFn: () => api.get<KpiCheckIn[]>(`/api/v1/kpi/goals/${goal!.id}/check-ins`),
    enabled: !!goal,
  });
  const save = useMutation({
    mutationFn: () => api.post(`/api/v1/kpi/goals/${goal!.id}/check-ins`, { value, note: note || null }),
    onSuccess: () => {
      toast.success(t("common.saved")); setValue(""); setNote("");
      void qc.invalidateQueries({ queryKey: key("kpi") }); void qc.invalidateQueries({ queryKey: key("me", "kpi") });
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={!!goal} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{goal?.title}</DialogTitle></DialogHeader>
        {goal?.canCheckIn && (
          <div className="flex flex-wrap items-end gap-2">
            <TextField id="ci-val" inputMode="decimal" label={`${t("kpi.actual")} (${goal.unit ?? ""})`} value={value} onChange={(e) => setValue(e.target.value)} />
            <TextField id="ci-note" label={t("attendance.note")} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button disabled={!/^\d+(\.\d+)?$/.test(value) || save.isPending} onClick={() => save.mutate()}>{t("kpi.checkIn")}</Button>
          </div>
        )}
        <p className="text-sm font-medium">{t("kpi.history")}</p>
        <ul className="max-h-60 divide-y overflow-y-auto text-sm">
          {(history.data ?? []).map((c) => (
            <li key={c.id} className="py-2"><b>{formatNumber(Number(c.value), locale)}</b> · {c.createdByName ?? "—"} · {formatDateTime(c.createdAt, locale)}{c.note && <div className="text-muted-foreground">{c.note}</div>}</li>
          ))}
          {history.data?.length === 0 && <li className="py-2 text-muted-foreground">{t("common.noData")}</li>}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

export function GoalTable({ goals, onEdit, onCheckIn, onDelete, showEmployee }: {
  goals: KpiGoal[]; onEdit?: (g: KpiGoal) => void; onCheckIn: (g: KpiGoal) => void; onDelete?: (g: KpiGoal) => void; showEmployee: boolean;
}) {
  const { t, locale } = useI18n();
  if (goals.length === 0) return <EmptyState title={t("kpi.empty")} />;
  return (
    <Table>
      <TableHeader><TableRow>
        {showEmployee && <TableHead>{t("attendance.employee")}</TableHead>}
        <TableHead>{t("kpi.goal")}</TableHead><TableHead>{t("kpi.period")}</TableHead><TableHead>{t("kpi.target")}</TableHead>
        <TableHead>{t("kpi.actual")}</TableHead><TableHead>{t("kpi.weight")}</TableHead><TableHead>{t("kpi.achievement")}</TableHead>
        <TableHead>{t("common.status")}</TableHead><TableHead />
      </TableRow></TableHeader>
      <TableBody>
        {goals.map((g) => (
          <TableRow key={g.id} data-testid="kpi-row">
            {showEmployee && <TableCell>{g.employeeCode} · {g.employeeName}</TableCell>}
            <TableCell className="font-medium">{g.title}{g.direction === "LOWER_IS_BETTER" && " ↓"}</TableCell>
            <TableCell>{g.period}</TableCell>
            <TableCell>{formatNumber(Number(g.target), locale)} {g.unit}</TableCell>
            <TableCell>{formatNumber(Number(g.actual), locale)} {g.unit}</TableCell>
            <TableCell>{formatNumber(Number(g.weight), locale)}%</TableCell>
            <TableCell>{formatPercent(Number(g.achievement), locale)}</TableCell>
            <TableCell><StatusBadge status={g.status}>{t(`kpi.statuses.${g.status}`)}</StatusBadge></TableCell>
            <TableCell>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon" aria-label={g.canCheckIn ? t("kpi.checkIn") : t("kpi.history")} onClick={() => onCheckIn(g)}>
                  {g.canCheckIn ? <TrendingUp className="size-4" /> : <History className="size-4" />}
                </Button>
                {g.canEdit && onEdit && <Button variant="ghost" size="icon" aria-label={t("common.edit")} onClick={() => onEdit(g)}><Pencil className="size-4" /></Button>}
                {g.canEdit && onDelete && (
                  <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
                    title={t("common.delete")} description={t("kpi.deleteConfirm")} onConfirm={() => onDelete(g)} />
                )}
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function MyKpiView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const [period, setPeriod] = useState(currentQuarter());
  const [checkIn, setCheckIn] = useState<KpiGoal | null>(null);
  const mine = useQuery({
    queryKey: key("me", "kpi", period),
    queryFn: () => api.get<MyKpi>("/api/v1/me/kpi", { query: { period } }),
    enabled: PERIOD.test(period),
  });
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Input value={period} onChange={(e) => setPeriod(e.target.value)} className="w-32" aria-label={t("kpi.period")} />
        <span className="text-sm">{t("kpi.score")}: <b data-testid="my-kpi-score">{mine.data?.score != null ? formatNumber(Number(mine.data.score), locale) : t("kpi.noScore")}</b></span>
      </div>
      <Card className="gap-0 py-0">
        {mine.isPending ? <TableSkeleton /> : mine.error ? <ErrorState error={mine.error} onRetry={() => mine.refetch()} />
          : <GoalTable goals={mine.data.goals} onCheckIn={setCheckIn} showEmployee={false} />}
      </Card>
      <CheckInDialog goal={checkIn} onClose={() => setCheckIn(null)} />
    </div>
  );
}

export function KpiView() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { canAnyScope } = useSession();
  const [period, setPeriod] = useState(currentQuarter());
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<KpiGoal | null>(null);
  const [open, setOpen] = useState(false);
  const [checkIn, setCheckIn] = useState<KpiGoal | null>(null);
  const validPeriod = PERIOD.test(period);
  const goals = useQuery({
    queryKey: key("kpi", "goals", period, page),
    queryFn: () => api.get<Page<KpiGoal>>("/api/v1/kpi/goals", { query: { period, page, size: 20 } }),
    enabled: validPeriod, placeholderData: keepPreviousData,
  });
  const scores = useQuery({
    queryKey: key("kpi", "scores", period),
    queryFn: () => api.get<KpiScoreRow[]>("/api/v1/kpi/scores", { query: { period } }),
    enabled: validPeriod,
  });
  const remove = async (g: KpiGoal) => {
    try { await api.delete(`/api/v1/kpi/goals/${g.id}`); await qc.invalidateQueries({ queryKey: key("kpi") }); }
    catch (e) { toast.error(errorMessage(e, tDynamic)); }
  };
  return (
    <div>
      <PageHeader title={t("kpi.title")} description={t("kpi.subtitle")} actions={<>
        <Input value={period} onChange={(e) => { setPeriod(e.target.value); setPage(0); }} className="w-32" aria-label={t("kpi.period")} />
        {canAnyScope("kpi:create") && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />{t("kpi.add")}</Button>}
      </>} />
      <Tabs defaultValue="goals">
        <TabsList>
          <TabsTrigger value="goals">{t("kpi.goals")}</TabsTrigger>
          <TabsTrigger value="scores">{t("kpi.scores")}</TabsTrigger>
        </TabsList>
        <TabsContent value="goals">
          <Card className="gap-0 py-0">
            {!validPeriod ? <EmptyState title={t("kpi.periodHint")} /> : goals.isPending ? <TableSkeleton /> : goals.error ? <ErrorState error={goals.error} onRetry={() => goals.refetch()} /> : (
              <>
                <GoalTable goals={goals.data.items} showEmployee onCheckIn={setCheckIn} onEdit={(g) => { setEditing(g); setOpen(true); }} onDelete={remove} />
                <Pagination page={goals.data.page} totalPages={goals.data.totalPages} totalElements={goals.data.totalElements} onPageChange={setPage} />
              </>
            )}
          </Card>
        </TabsContent>
        <TabsContent value="scores">
          <Card>
            <CardHeader><CardTitle>{t("kpi.scores")} · {period}</CardTitle></CardHeader>
            <CardContent>
              {(scores.data ?? []).length === 0 ? <EmptyState title={t("kpi.empty")} /> : (
                <Table>
                  <TableHeader><TableRow><TableHead>{t("attendance.employee")}</TableHead><TableHead>{t("kpi.goals")}</TableHead><TableHead>{t("kpi.weight")}</TableHead><TableHead>{t("kpi.score")}</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {scores.data!.map((s) => (
                      <TableRow key={s.employeeId}>
                        <TableCell>{s.employeeCode} · {s.employeeName}</TableCell><TableCell>{s.goals}</TableCell>
                        <TableCell>{formatNumber(Number(s.totalWeight), locale)}%</TableCell>
                        <TableCell className="font-semibold">{s.score != null ? formatNumber(Number(s.score), locale) : t("kpi.noScore")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <GoalDialog goal={editing} open={open} onOpenChange={setOpen} period={validPeriod ? period : currentQuarter()} />
      <CheckInDialog goal={checkIn} onClose={() => setCheckIn(null)} />
    </div>
  );
}
