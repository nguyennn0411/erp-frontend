"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { WfDepartment, WfOverview, WfStatus, WfWait } from "@/types/api";

import { DEPARTMENTS } from "./shared";
import { TaskSheet } from "./task-sheet";

type Side = WfDepartment | "NONE";
const STATUSES: WfStatus[] = ["BLOCKED", "TODO", "IN_PROGRESS", "REVISION", "QC_PENDING", "APPROVED"];
const side = (d: WfDepartment | null): Side => d ?? "NONE";

function Tile({ label, value, hint, alert }: { label: string; value: React.ReactNode; hint?: string; alert?: boolean }) {
  return (
    <Card className="gap-1 p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className={alert ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"}>{hint ?? " "}</p>
    </Card>
  );
}

const Num = ({ n, bad }: { n: number; bad?: boolean }) => <TableCell className={n && bad ? "text-right font-medium text-destructive tabular-nums" : "text-right tabular-nums"}>{n || "—"}</TableCell>;

export function OverviewView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const [filter, setFilter] = useState<{ waiting: Side; on: Side } | null>(null);
  const [task, setTask] = useState<string | null>(null);
  const q = useQuery({ queryKey: key("workflow", "overview"), queryFn: () => api.get<WfOverview>("/api/v1/workflow/overview"), refetchInterval: 60_000 });
  const o = q.data;
  const deptName = (d: Side, none: string) => (d === "NONE" ? none : t(`wf.departments.${d}`));
  const matches = (w: WfWait, f: { waiting: Side; on: Side }) => side(w.waiting) === f.waiting && side(w.on) === f.on;
  const rows = o ? ([...DEPARTMENTS, "NONE"] as Side[]).filter((d) => o.waits.some((w) => side(w.waiting) === d)) : [];
  const cols = o ? ([...DEPARTMENTS, "NONE"] as Side[]).filter((d) => o.waits.some((w) => side(w.on) === d)) : [];
  const shown = o?.waits.filter((w) => !filter || matches(w, filter)) ?? [];
  return (
    <div>
      <PageHeader title={t("wf.overview.title")} description={t("wf.overview.subtitle")} />
      {q.isPending ? <TableSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : o && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6" data-testid="wf-totals">
            <Tile label={t("wf.overview.open")} value={o.totals.open} hint={o.totals.overdue ? t("wf.overview.late", { count: o.totals.overdue }) : t("wf.overview.soon", { count: o.totals.dueSoon })} alert={o.totals.overdue > 0} />
            <Tile label={t("wf.overview.blocked")} value={o.totals.blocked} />
            <Tile label={t("wf.overview.waitingCheck")} value={o.totals.waitingCheck} />
            <Tile label={t("wf.overview.handoffs")} value={o.totals.handoffsWaiting} hint={o.totals.handoffsOverdue ? t("wf.overview.late", { count: o.totals.handoffsOverdue }) : undefined} alert={o.totals.handoffsOverdue > 0} />
            <Tile label={t("wf.overview.issues")} value={o.totals.openIssues} hint={o.totals.criticalIssues ? t("wf.overview.critical", { count: o.totals.criticalIssues }) : undefined} alert={o.totals.criticalIssues > 0} />
            <Tile label={t("wf.overview.onTime")} value={o.totals.onTimePercent === null ? "—" : `${o.totals.onTimePercent}%`}
              hint={`${t("wf.overview.doneCount", { count: o.totals.done })}${o.totals.averageRevisions === null ? "" : ` · ${t("wf.overview.revisions", { count: o.totals.averageRevisions })}`}`} />
          </div>

          {o.waits.length === 0 ? <Card className="p-6 text-center text-sm text-muted-foreground">{t("wf.overview.allClear")}</Card> : (
            <>
              <section>
                <h2 className="text-base font-medium">{t("wf.overview.matrix")}</h2>
                <p className="mb-2 text-sm text-muted-foreground">{t("wf.overview.matrixHint")}</p>
                <Card className="w-fit max-w-full gap-0 overflow-x-auto py-0">
                  <Table data-testid="wait-matrix">
                    <TableHeader><TableRow><TableHead>{t("wf.overview.waitingDept")} ↓ · {t("wf.overview.mustAct")} →</TableHead>{cols.map((c) => <TableHead key={c} className="text-center">{deptName(c, t("wf.overview.outside"))}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>{rows.map((r) => (
                      <TableRow key={r}><TableCell className="font-medium">{deptName(r, t("wf.overview.noWaiting"))}</TableCell>{cols.map((c) => {
                        const list = o.waits.filter((w) => matches(w, { waiting: r, on: c }));
                        const on = filter?.waiting === r && filter.on === c;
                        return <TableCell key={c} className="text-center">{list.length === 0 ? <span className="text-muted-foreground">·</span> : (
                          <Button size="sm" variant={on ? "default" : "outline"} aria-pressed={on} className={!on && list.some((w) => w.overdue) ? "border-destructive/50 text-destructive" : undefined}
                            aria-label={`${deptName(r, t("wf.overview.noWaiting"))} → ${deptName(c, t("wf.overview.outside"))}: ${list.length}`}
                            onClick={() => setFilter(on ? null : { waiting: r, on: c })}>{list.length}</Button>)}</TableCell>;
                      })}</TableRow>
                    ))}</TableBody>
                  </Table>
                </Card>
              </section>
              <section>
                <div className="mb-2 flex items-center gap-3"><h2 className="text-base font-medium">{t("wf.overview.waits")} ({shown.length})</h2>
                  {filter && <Button size="sm" variant="ghost" onClick={() => setFilter(null)}>{t("wf.overview.clear")}</Button>}</div>
                <Card className="gap-0 py-0">
                  <Table>
                    <TableHeader><TableRow><TableHead>{t("wf.overview.mustAct")}</TableHead><TableHead>{t("wf.overview.reason")}</TableHead><TableHead>{t("wf.name")}</TableHead><TableHead>{t("wf.overview.waitingDept")}</TableHead><TableHead>{t("wf.overview.due")}</TableHead></TableRow></TableHeader>
                    <TableBody>{shown.map((w, i) => (
                      <TableRow key={`${w.kind}-${w.number}-${i}`} data-testid="wf-wait">
                        <TableCell><span className="font-medium">{deptName(side(w.on), t("wf.overview.outside"))}</span><div className="text-xs text-muted-foreground">{w.person}</div></TableCell>
                        <TableCell className="max-w-72 whitespace-normal">{t(`wf.overview.kinds.${w.kind}`)}{w.detail && <div className="text-xs text-muted-foreground">{w.detail}</div>}</TableCell>
                        <TableCell className="max-w-80 whitespace-normal"><button type="button" className="text-left hover:underline" onClick={() => setTask(w.taskId)}>{w.name}</button><div className="text-xs text-muted-foreground">{w.number}{w.productCode && ` · ${w.productCode}`}</div></TableCell>
                        <TableCell>{w.waiting ? t(`wf.departments.${w.waiting}`) : "—"}</TableCell>
                        <TableCell className={w.overdue ? "font-medium text-destructive" : undefined}>{formatDate(w.due, locale)}{w.overdue && ` · ${t("wf.flags.OVERDUE")}`}</TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </Card>
              </section>
            </>
          )}

          <section>
            <h2 className="mb-2 text-base font-medium">{t("wf.overview.products")}</h2>
            <Card className="gap-0 py-0"><Table>
              <TableHeader><TableRow><TableHead>{t("wf.product")}</TableHead><TableHead>{t("wf.stage")}</TableHead><TableHead className="text-right">C2</TableHead><TableHead className="text-right">C3</TableHead><TableHead className="text-right">{t("wf.progress")}</TableHead><TableHead className="text-right">{t("wf.blocked")}</TableHead><TableHead className="text-right">{t("wf.overdueOnly")}</TableHead><TableHead>{t("wf.launch")}</TableHead></TableRow></TableHeader>
              <TableBody>{o.products.length === 0 ? <TableRow><TableCell colSpan={8} className="text-muted-foreground">{t("wf.noProducts")}</TableCell></TableRow> : o.products.map((p) => (
                <TableRow key={p.id}><TableCell><span className="font-medium">{p.code}</span><div className="text-xs text-muted-foreground">{p.name}</div></TableCell>
                  <TableCell>{t(`wf.stages.${p.stage}`)}{p.launchDecision && <div className="text-xs text-muted-foreground">{t(`wf.c3.decisions.${p.launchDecision}`)}</div>}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.c2Ok}/13</TableCell><TableCell className="text-right tabular-nums">{p.c3Ok}/19</TableCell><TableCell className="text-right tabular-nums">{p.done}/{p.tasks}</TableCell>
                  <Num n={p.blocked} /><Num n={p.overdue} bad /><TableCell>{p.targetLaunch ? formatDate(p.targetLaunch, locale) : "—"}</TableCell></TableRow>
              ))}</TableBody>
            </Table></Card>
          </section>

          <section>
            <h2 className="mb-2 text-base font-medium">{t("wf.overview.departments")}</h2>
            <Card className="gap-0 py-0"><Table data-testid="wf-departments">
              <TableHeader><TableRow><TableHead>{t("wf.department")}</TableHead>{STATUSES.map((s) => <TableHead key={s} className="text-right">{t(`wf.statuses.${s}`)}</TableHead>)}<TableHead className="text-right">{t("wf.overview.overdue")}</TableHead><TableHead className="text-right">{t("wf.overview.receive")}</TableHead><TableHead className="text-right">{t("wf.overview.issues")}</TableHead></TableRow></TableHeader>
              <TableBody>{o.departments.map((d) => <TableRow key={d.department}><TableCell className="font-medium">{t(`wf.departments.${d.department}`)}</TableCell>{STATUSES.map((s) => <Num key={s} n={d.tasks[s] ?? 0} />)}<Num n={d.overdue} bad /><Num n={d.toReceive} /><Num n={d.openIssues} /></TableRow>)}</TableBody>
            </Table></Card>
          </section>

          <section>
            <h2 className="mb-2 text-base font-medium">{t("wf.overview.people")}</h2>
            <Card className="gap-0 py-0"><Table>
              <TableHeader><TableRow><TableHead>{t("wf.member")}</TableHead>{(["openWork", "overdue", "blocked", "toCheck", "receive", "issues", "done"] as const).map((k) => <TableHead key={k} className="text-right">{t(`wf.overview.${k}`)}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{o.people.length === 0 ? <TableRow><TableCell colSpan={8} className="text-muted-foreground">{t("wf.noTeam")}</TableCell></TableRow> : o.people.map((p) => (
                <TableRow key={p.userId}><TableCell><span className="font-medium">{p.name}</span><div className="text-xs text-muted-foreground">{t(`wf.roles.${p.roleCode}`)}</div></TableCell>
                  <Num n={p.open} /><Num n={p.overdue} bad /><Num n={p.blocked} /><Num n={p.toCheck} /><Num n={p.toReceive} /><Num n={p.issues} /><Num n={p.done} /></TableRow>
              ))}</TableBody>
            </Table></Card>
          </section>
        </div>
      )}
      <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
    </div>
  );
}
