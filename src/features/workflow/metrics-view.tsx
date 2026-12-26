"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Info, Pencil, Plus, Trash2 } from "lucide-react";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDate, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { WfMetric, WfMetricBoard, WfMetricRow, WfMetricStatus } from "@/types/api";

import { IdSelect, StatusBadge } from "../hr/shared";
import { useWfRun, useWfTeam } from "./shared";
import { TaskSheet } from "./task-sheet";

const TONE: Record<WfMetricStatus, string> = { PROPOSED: "DRAFT", MEASURING: "SUBMITTED", APPROVED: "APPROVED", RETIRED: "INACTIVE" };
const OUTCOME_TONE = { MEET: "APPROVED", BELOW: "REJECTED", TRACK: "DRAFT", NO_DATA: "SUBMITTED" };

/** People type percentages as 95, the API stores 0.95. */
const scale = (m: WfMetric) => (m.unit === "PERCENT" ? 100 : 1);
const toInput = (m: WfMetric, v: number) => String(Number((v * scale(m)).toFixed(2)));
const fromInput = (m: WfMetric, s: string) => (s.trim() === "" ? NaN : Number((Number(s.replace(",", ".")) / scale(m)).toFixed(4)));

function useMetricText() {
  const { t, tDynamic, locale } = useI18n();
  const value = (m: WfMetric, v: number) => {
    const n = formatNumber(Number((v * scale(m)).toFixed(m.unit === "PERCENT" ? 1 : 2)), locale);
    return m.unit === "PERCENT" ? `${n}%` : `${n} ${m.unit === "PER_DAY" || m.unit === "OTHER" ? tDynamic(`wf.metric.units.${m.code}`, "") : t(`wf.metric.units.${m.unit}`)}`.trim();
  };
  return {
    value, name: (code: string) => tDynamic(`wf.metric.names.${code}`, code), how: (code: string) => tDynamic(`wf.metric.how.${code}`, ""), note: (code: string) => tDynamic(`wf.metric.notes.${code}`, ""),
    target: (m: WfMetric) => (m.target === null ? t("wf.metric.trackOnly") : `${m.direction === "MIN" ? "≥" : "≤"} ${value(m, m.target)}`),
  };
}

function LogDialog({ metric, board, row, onClose }: { metric: WfMetric; board: WfMetricBoard; row: WfMetricRow | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const text = useMetricText();
  const team = useWfTeam();
  const run = useWfRun(onClose);
  const [week, setWeek] = useState<string | null>(row?.week ?? board.weeks[1]);
  const [userId, setUserId] = useState<string | null>(row?.userId ?? null);
  const [f, setF] = useState({ value: row ? toInput(metric, row.value) : "", sample: row ? String(row.sample) : "", sourceRef: row?.log?.sourceRef ?? "", note: row?.log?.note ?? "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const value = fromInput(metric, f.value);
  const sample = Number(f.sample);
  // colleagues in the role the metric is about first
  const people = [...(team.data?.members ?? [])].sort((a, b) => Number(b.roleCode === metric.role) - Number(a.roleCode === metric.role));
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("wf.metric.logTitle")} · {metric.code}</DialogTitle><DialogDescription>{text.how(metric.code)}</DialogDescription></DialogHeader>
        <FieldGroup>
          {row ? <p className="text-sm">{row.name} · {t("wf.metric.weekOf", { date: formatDate(row.week, locale) })}</p> : <>
            <IdSelect id="m-week" label={t("wf.metric.week")} value={week} onChange={setWeek} options={board.weeks.map((w) => ({ id: w, label: formatDate(w, locale) }))} />
            <IdSelect id="m-person" label={t("wf.member")} value={userId} onChange={setUserId} noneLabel="—" options={people.map((p) => ({ id: p.userId, label: `${p.name ?? ""} · ${t(`wf.roles.${p.roleCode}`)}` }))} />
          </>}
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="m-value" inputMode="decimal" label={`${t("wf.metric.value")}${metric.unit === "PERCENT" ? " (%)" : ""}`} value={f.value} onChange={set("value")} />
            <TextField id="m-sample" inputMode="numeric" label={t("wf.metric.sample")} hint={t("wf.metric.sampleHint", { count: board.minSample })} value={f.sample} onChange={set("sample")} />
          </div>
          <TextField id="m-source" label={t("wf.metric.source")} hint={t("wf.metric.sourceHint")} value={f.sourceRef} onChange={set("sourceRef")} />
          <TextField id="m-note" label={`${t("wf.notes")} (${t("common.optional").toLowerCase()})`} value={f.note} onChange={set("note")} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={run.isPending || !week || !userId || !(value >= 0) || !Number.isInteger(sample) || sample < 1 || !f.sourceRef.trim()}
            onClick={() => run.mutate({ method: "put", path: `/metrics/${metric.code}/log`, body: { week, userId, value, sample, sourceRef: f.sourceRef, note: f.note || null, version: row?.log?.version ?? null } })}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MetricDialog({ metric: m, board, onClose }: { metric: WfMetric; board: WfMetricBoard; onClose: () => void }) {
  const { t, locale } = useI18n();
  const text = useMetricText();
  const run = useWfRun();
  const [target, setTarget] = useState<string | null>(null);
  const [log, setLog] = useState<{ row: WfMetricRow | null } | null>(null);
  const saveTarget = useWfRun(() => setTarget(null));
  const status = (s: WfMetricStatus) => run.mutate({ method: "put", path: `/metrics/${m.code}/status`, body: { status: s, version: m.version } });
  const newTarget = fromInput(m, target ?? "");
  const manualEdit = !m.automatic && board.canManage;
  const note = text.note(m.code);
  if (log) return <LogDialog metric={m} board={board} row={log.row} onClose={() => setLog(null)} />;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl" data-testid="metric-detail">
        <DialogHeader><DialogTitle>{m.code} · {text.name(m.code)}</DialogTitle><DialogDescription>{text.how(m.code)}</DialogDescription></DialogHeader>
        {note && <p className="text-sm text-muted-foreground">{note}</p>}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span className="flex items-center gap-1">{t("wf.metric.target")}: <b>{text.target(m)}</b>
            {board.canManage && m.direction !== "TRACK" && m.status !== "APPROVED" && target === null && <Button size="icon-sm" variant="ghost" aria-label={t("wf.metric.editTarget")} onClick={() => setTarget(m.target === null ? "" : toInput(m, m.target))}><Pencil /></Button>}</span>
          <span>{t("wf.metric.average")}: <b>{m.average === null ? "—" : text.value(m, m.average)}</b></span>
          <span className="flex items-center gap-2">{t("wf.metric.status")}: <StatusBadge status={TONE[m.status]}>{t(`wf.metric.statuses.${m.status}`)}</StatusBadge>{m.approvedBy && <span className="text-muted-foreground">{m.approvedBy}, {formatDate(m.approvedAt, locale)}</span>}</span>
        </div>
        {target !== null && (
          <div className="flex items-end gap-2">
            <div className="w-40"><TextField id="m-target" inputMode="decimal" label={`${t("wf.metric.newTarget")}${m.unit === "PERCENT" ? " (%)" : ""}`} value={target} onChange={(e) => setTarget(e.target.value)} /></div>
            <Button disabled={!(newTarget >= 0) || saveTarget.isPending} onClick={() => saveTarget.mutate({ method: "put", path: `/metrics/${m.code}/target`, body: { target: newTarget, version: m.version } })}>{t("common.save")}</Button>
            <Button variant="outline" onClick={() => setTarget(null)}>{t("common.cancel")}</Button>
          </div>
        )}
        <div className="rounded-md border">
          <Table>
            <TableHeader><TableRow><TableHead>{t("wf.metric.week")}</TableHead><TableHead>{t("wf.member")}</TableHead><TableHead className="text-right">{t("wf.metric.value")}</TableHead><TableHead className="text-right">{t("wf.metric.sample")}</TableHead><TableHead>{t("wf.metric.counts")}</TableHead>{manualEdit && <TableHead />}</TableRow></TableHeader>
            <TableBody>{m.rows.length === 0 ? <TableRow><TableCell colSpan={manualEdit ? 6 : 5} className="whitespace-normal text-muted-foreground">{t(m.automatic ? "wf.metric.noRows" : "wf.metric.noManualRows")}</TableCell></TableRow> : m.rows.map((r) => (
              <TableRow key={`${r.week}-${r.userId}`} data-testid="metric-row">
                <TableCell>{formatDate(r.week, locale)}</TableCell>
                <TableCell>{r.name ?? t("wf.metric.team")}{r.log && <div className="text-xs whitespace-normal text-muted-foreground">{r.log.sourceRef}{r.log.note && ` · ${r.log.note}`} · {r.log.recordedBy}</div>}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{r.sample === 0 ? "—" : text.value(m, r.value)}</TableCell>
                <TableCell className="text-right tabular-nums">{r.sample}{r.excluded > 0 && <div className="text-xs text-muted-foreground">{t("wf.metric.excluded", { count: r.excluded })}</div>}</TableCell>
                <TableCell className="text-muted-foreground">{r.valid ? t("wf.metric.counted") : r.week === board.weeks[0] ? t("wf.metric.running") : t("wf.metric.small", { count: board.minSample })}</TableCell>
                {manualEdit && <TableCell className="text-right whitespace-nowrap">{r.log && <>
                  <Button size="icon-sm" variant="ghost" aria-label={t("common.edit")} onClick={() => setLog({ row: r })}><Pencil /></Button>
                  <ConfirmDialog trigger={<Button size="icon-sm" variant="ghost" aria-label={t("common.delete")}><Trash2 /></Button>} title={t("wf.metric.deleteTitle")} description={`${r.name ?? ""} · ${formatDate(r.week, locale)}`}
                    confirmLabel={t("common.delete")} onConfirm={() => run.mutateAsync({ method: "delete", path: `/metrics/logs/${r.log!.id}` }).catch(() => undefined)} />
                </>}</TableCell>}
              </TableRow>
            ))}</TableBody>
          </Table>
        </div>
        <DialogFooter className="flex-wrap">
          {manualEdit && <Button variant="outline" className="sm:mr-auto" onClick={() => setLog({ row: null })}><Plus />{t("wf.metric.logTitle")}</Button>}
          {m.status === "MEASURING" && board.isDirector && !m.canApprove && <p className="self-center text-sm text-muted-foreground">{t("wf.metric.needWeeks", { count: board.minWeeks })}</p>}
          {m.status === "RETIRED" && board.canManage && <Button variant="outline" disabled={run.isPending} onClick={() => status("PROPOSED")}>{t("wf.metric.restore")}</Button>}
          {(m.status === "PROPOSED" || m.status === "MEASURING") && board.canManage && <Button variant="outline" disabled={run.isPending} onClick={() => status("RETIRED")}>{t("wf.metric.retire")}</Button>}
          {m.status === "PROPOSED" && board.canManage && <Button disabled={run.isPending} onClick={() => status("MEASURING")}>{t("wf.metric.measure")}</Button>}
          {m.status === "APPROVED" && board.isDirector && <Button variant="outline" disabled={run.isPending} onClick={() => status("MEASURING")}>{t("wf.metric.reopen")}</Button>}
          {m.canApprove && <ConfirmDialog trigger={<Button disabled={run.isPending}>{t("wf.metric.approve")}</Button>} destructive={false} title={`${t("wf.metric.approve")}: ${m.code}`}
            description={t("wf.metric.approveHint", { target: text.target(m) })} onConfirm={() => run.mutateAsync({ method: "put", path: `/metrics/${m.code}/status`, body: { status: "APPROVED", version: m.version } }).catch(() => undefined)} />}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MetricsView() {
  const { t } = useI18n();
  const text = useMetricText();
  const key = useCompanyKey();
  const [sla, setSla] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [task, setTask] = useState<string | null>(null);
  const q = useQuery({ queryKey: key("workflow", "metrics"), queryFn: () => api.get<WfMetricBoard>("/api/v1/workflow/metrics"), refetchInterval: 60_000 });
  const b = q.data;
  const byCode = (code: string) => b!.metrics.find((m) => m.code === code)!;
  const list = b?.metrics.filter((m) => m.sla === sla) ?? [];
  return (
    <div>
      <PageHeader title={t("wf.metric.title")} description={t("wf.metric.subtitle")} />
      {q.isPending ? <TableSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : b && (
        <div className="space-y-8">
          <div className="flex gap-2 rounded-md border bg-muted/40 p-3 text-sm"><Info className="mt-0.5 size-4 shrink-0" /><p>{t("wf.metric.trial")}{!b.all && ` ${t("wf.metric.ownOnly")}`}</p></div>

          <section>
            <h2 className="mb-2 text-base font-medium">{t("wf.metric.late")} ({b.late.length})</h2>
            <Card className="gap-0 py-0"><Table data-testid="metric-late">
              <TableHeader><TableRow><TableHead>{t("wf.metric.mustAct")}</TableHead><TableHead>{t("wf.metric.waitingFor")}</TableHead><TableHead>{t("wf.name")}</TableHead><TableHead className="text-right">{t("wf.metric.elapsed")}</TableHead><TableHead className="text-right">{t("wf.metric.limit")}</TableHead></TableRow></TableHeader>
              <TableBody>{b.late.length === 0 ? <TableRow><TableCell colSpan={5} className="text-muted-foreground">{t("wf.metric.noLate")}</TableCell></TableRow> : b.late.map((l) => (
                <TableRow key={`${l.code}-${l.taskId}`}>
                  <TableCell className="font-medium">{l.person ?? t("wf.anyApprover")}</TableCell>
                  <TableCell className="whitespace-normal">{text.name(l.code)}<div className="text-xs text-muted-foreground">{l.code}</div></TableCell>
                  <TableCell className="max-w-80 whitespace-normal"><button type="button" className="text-left hover:underline" onClick={() => setTask(l.taskId)}>{l.name}</button><div className="text-xs text-muted-foreground">{l.number}</div></TableCell>
                  <TableCell className="text-right font-medium text-destructive tabular-nums">{text.value(byCode(l.code), l.value)}</TableCell>
                  <TableCell className="text-right tabular-nums">{text.value(byCode(l.code), l.target)}</TableCell>
                </TableRow>
              ))}</TableBody>
            </Table></Card>
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-center gap-2" role="group" aria-label={t("wf.metric.title")}>
              <Button size="sm" variant={sla ? "outline" : "default"} aria-pressed={!sla} onClick={() => setSla(false)}>{t("wf.metric.kpis")}</Button>
              <Button size="sm" variant={sla ? "default" : "outline"} aria-pressed={sla} onClick={() => setSla(true)}>{t("wf.metric.slas")}</Button>
              <p className="text-sm text-muted-foreground">{t("wf.metric.rule", { weeks: b.weeks.length - 1, count: b.minSample })}</p>
            </div>
            <Card className="gap-0 py-0"><Table data-testid="metric-list">
              <TableHeader><TableRow><TableHead>{t("wf.metric.metric")}</TableHead><TableHead>{t("wf.role")}</TableHead><TableHead className="text-right">{t("wf.metric.target")}</TableHead><TableHead className="text-right">{t("wf.metric.average")}</TableHead><TableHead className="text-right">{t("wf.metric.weeks")}</TableHead><TableHead>{t("wf.metric.outcome")}</TableHead><TableHead>{t("wf.metric.status")}</TableHead></TableRow></TableHeader>
              <TableBody>{list.map((m) => (
                <TableRow key={m.code} data-testid={`metric-${m.code}`} className={m.status === "RETIRED" ? "opacity-60" : undefined}>
                  <TableCell className="max-w-80 whitespace-normal"><button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(m.code)}>{text.name(m.code)}</button>
                    <div className="text-xs text-muted-foreground">{m.code}{!m.automatic && ` · ${t("wf.metric.manual")}`}</div></TableCell>
                  <TableCell>{m.role ? t(`wf.roles.${m.role}`) : t(m.team ? "wf.metric.team" : "wf.metric.everybody")}</TableCell>
                  <TableCell className="text-right tabular-nums">{text.target(m)}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{m.average === null ? "—" : text.value(m, m.average)}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.validWeeks}</TableCell>
                  <TableCell><StatusBadge status={OUTCOME_TONE[m.outcome]}>{t(`wf.metric.outcomes.${m.outcome}`)}</StatusBadge></TableCell>
                  <TableCell><StatusBadge status={TONE[m.status]}>{t(`wf.metric.statuses.${m.status}`)}</StatusBadge></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table></Card>
          </section>
        </div>
      )}
      {b && open && <MetricDialog key={open} metric={byCode(open)} board={b} onClose={() => setOpen(null)} />}
      <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
    </div>
  );
}
