"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";

import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfErrorCode, WfIssue, WfIssueAction, WfNewIssue, WfSeverity, WfTask } from "@/types/api";

import { EnumSelect, IdSelect, StatusBadge } from "../hr/shared";
import { useWfRun, useWfTeam } from "./shared";
import { TaskSheet } from "./task-sheet";

const SEVERITIES: WfSeverity[] = ["CRITICAL", "MAJOR", "MINOR"];
const CODES: WfErrorCode[] = ["MISSING_INPUT", "WRONG_PRODUCT_DATA", "WRONG_SHAPE", "WRONG_COLOR", "WRONG_PATTERN", "TEXT_ERROR", "EXTRA_OBJECT", "UNVERIFIED_CLAIM", "POLICY_RISK",
  "COPYRIGHT_RISK", "WRONG_PRICE", "WRONG_SKU_VARIANT", "BROKEN_LINK", "NAMING_ERROR", "WRONG_FOLDER", "VERSION_OVERWRITE", "FORMULA_ERROR", "TRACKING_ERROR", "PERMISSION_ISSUE",
  "LATE_DELIVERY", "SECURITY_INCIDENT", "ACCOUNT_RESTRICTED", "DATA_EXPOSURE", "PHISHING", "OTHER"];
const DETECTED: WfIssue["detectedAt"][] = ["POST_LAUNCH", "HANDOFF", "LEADER_QC", "APPROVAL", "AI_QC", "SELF_QC"];
const TONE: Record<WfIssue["status"], string> = { OPEN: "ABSENT", IN_REPAIR: "IN_PROGRESS", READY_FOR_RECHECK: "SUBMITTED", ESCALATED: "REJECTED", CLOSED: "DONE", WONT_FIX: "INACTIVE" };

export const blockingIssues = (list: WfNewIssue[]) => list.some((i) => i.severity !== "MINOR");
export const validIssues = (list: WfNewIssue[]) => list.every((i) => i.description.trim());

function LongText({ id, label, value, onChange, rows = 2 }: { id: string; label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel><Textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} /></Field>;
}

/** The errors found in a check; each becomes an issue of the person who made the output. */
export function IssueEditor({ value, onChange }: { value: WfNewIssue[]; onChange: (v: WfNewIssue[]) => void }) {
  const { t } = useI18n();
  const set = (n: number, patch: Partial<WfNewIssue>) => onChange(value.map((x, i) => (i === n ? { ...x, ...patch } : x)));
  return (
    <section className="space-y-2" data-testid="issue-editor">
      <div className="flex items-center justify-between"><h3 className="text-sm font-medium">{t("wf.issue.found")} ({value.length})</h3>
        <Button type="button" size="sm" variant="outline" onClick={() => onChange([...value, { errorCode: "MISSING_INPUT", severity: "MAJOR", description: "" }])}><Plus className="size-4" />{t("wf.issue.add")}</Button></div>
      {value.map((x, n) => (
        <div key={n} className="space-y-2 rounded-md border p-3">
          <div className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
            <EnumSelect id={`ie-code-${n}`} label={t("wf.issue.errorCode")} value={x.errorCode} values={CODES} labelOf={(v) => t(`wf.issue.codes.${v}`)} onChange={(v) => set(n, { errorCode: v })} />
            <EnumSelect id={`ie-sev-${n}`} label={t("wf.issue.severity")} value={x.severity} values={SEVERITIES} labelOf={(v) => t(`wf.issue.severities.${v}`)} onChange={(v) => set(n, { severity: v })} />
            <Button type="button" size="icon" variant="ghost" aria-label={t("wf.issue.remove")} onClick={() => onChange(value.filter((_, i) => i !== n))}><X className="size-4" /></Button>
          </div>
          <LongText id={`ie-text-${n}`} label={t("wf.issue.description")} value={x.description} onChange={(v) => set(n, { description: v })} />
        </div>
      ))}
    </section>
  );
}

/** Reports an error outside a check. With no task given, one is chosen from the open work and the finished tasks. */
export function ReportIssueDialog({ taskId, onClose }: { taskId?: string; onClose: () => void }) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const [task, setTask] = useState<string | null>(taskId ?? null);
  const [at, setAt] = useState<WfIssue["detectedAt"]>("POST_LAUNCH");
  const [issue, setIssue] = useState<WfNewIssue>({ errorCode: "OTHER", severity: "MAJOR", description: "" });
  const [asset, setAsset] = useState("");
  const [due, setDue] = useState("");
  const run = useWfRun(onClose);
  const tasks = useQuery({
    queryKey: key("workflow", "tasks", "for-issue"), enabled: !taskId,
    queryFn: async () => (await Promise.all([api.get<WfTask[]>("/api/v1/workflow/tasks"), api.get<WfTask[]>("/api/v1/workflow/tasks", { query: { status: "DONE" } })])).flat(),
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t("wf.issue.report")}</DialogTitle></DialogHeader>
        <FieldGroup>
          {!taskId && <IdSelect id="ri-task" label={t("wf.issue.task")} value={task} onChange={setTask} noneLabel="—" options={(tasks.data ?? []).map((x) => ({ id: x.id, label: `${x.number} · ${x.name}` }))} />}
          <div className="grid gap-3 sm:grid-cols-3">
            <EnumSelect id="ri-at" label={t("wf.issue.detectedAt")} value={at} values={DETECTED} labelOf={(v) => t(`wf.issue.detected.${v}`)} onChange={setAt} />
            <EnumSelect id="ri-code" label={t("wf.issue.errorCode")} value={issue.errorCode} values={CODES} labelOf={(v) => t(`wf.issue.codes.${v}`)} onChange={(v) => setIssue({ ...issue, errorCode: v })} />
            <EnumSelect id="ri-sev" label={t("wf.issue.severity")} value={issue.severity} values={SEVERITIES} labelOf={(v) => t(`wf.issue.severities.${v}`)} onChange={(v) => setIssue({ ...issue, severity: v })} />
          </div>
          <LongText id="ri-text" rows={3} label={t("wf.issue.description")} value={issue.description} onChange={(v) => setIssue({ ...issue, description: v })} />
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
            <TextField id="ri-asset" label={`${t("wf.issue.asset")} (${t("common.optional").toLowerCase()})`} value={asset} onChange={(e) => setAsset(e.target.value)} />
            <TextField id="ri-due" type="date" label={t("wf.issue.due")} value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={!task || !issue.description.trim() || run.isPending} data-testid="save-issue"
            onClick={() => run.mutate({ path: "/issues", body: { ...issue, taskId: task, detectedAt: at, asset: asset || null, dueDate: due || null } })}>{t("wf.issue.report")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IssueDialog({ issue, action, onClose }: { issue: WfIssue; action: Exclude<WfIssueAction, "START">; onClose: () => void }) {
  const { t } = useI18n();
  const team = useWfTeam();
  const [cause, setCause] = useState(issue.rootCause ?? "");
  const [fix, setFix] = useState(issue.repairAction ?? "");
  const [text, setText] = useState("");
  const [level, setLevel] = useState<"LEADER" | "DIRECTOR">(issue.escalation === "NONE" ? "LEADER" : "DIRECTOR");
  const [owner, setOwner] = useState<string | null>(issue.ownerId);
  const [due, setDue] = useState(issue.dueDate);
  const run = useWfRun(onClose);
  const base = `/issues/${issue.id}`;
  const send = (path: string, body: unknown, method?: "put") => run.mutate({ method, path: base + path, body });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t(`wf.issue.actions.${action}`)}</DialogTitle><DialogDescription>{issue.number} · {issue.description}</DialogDescription></DialogHeader>
        <FieldGroup>
          {action === "REPAIRED" && <><LongText id="is-cause" label={t("wf.issue.rootCause")} value={cause} onChange={setCause} /><LongText id="is-fix" label={t("wf.issue.repairAction")} value={fix} onChange={setFix} /></>}
          {action === "RECHECK" && <p className="text-sm"><b>{t("wf.issue.rootCause")}:</b> {issue.rootCause}<br /><b>{t("wf.issue.repairAction")}:</b> {issue.repairAction}</p>}
          {action === "ESCALATE" && <EnumSelect id="is-level" label={t("wf.issue.level")} value={level} values={["LEADER", "DIRECTOR"] as const} labelOf={(v) => t(`wf.issue.levels.${v}`)} onChange={setLevel} />}
          {action === "ASSIGN" && <div className="grid gap-3 sm:grid-cols-2">
            <IdSelect id="is-owner" label={t("wf.issue.owner")} value={owner} onChange={setOwner} options={(team.data?.members ?? []).filter((m) => m.active).map((m) => ({ id: m.userId, label: m.name ?? "" }))} />
            <TextField id="is-due" type="date" label={t("wf.issue.due")} min={issue.detectedOn} value={due} onChange={(e) => setDue(e.target.value)} /></div>}
          {(action === "RECHECK" || action === "ESCALATE" || action === "WONT_FIX") && <LongText id="is-text" label={t(action === "RECHECK" ? "wf.issue.noteLabel" : "wf.reason")} value={text} onChange={setText} />}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.close")}</Button>
          {action === "RECHECK" ? (
            <>
              <Button variant="destructive" disabled={!text.trim() || run.isPending} onClick={() => send("/recheck", { passed: false, note: text })}>{t("wf.issue.failed")}</Button>
              <Button disabled={run.isPending} onClick={() => send("/recheck", { passed: true, note: text || null })}>{t("wf.issue.passed")}</Button>
            </>
          ) : (
            <Button data-testid="run-issue" disabled={run.isPending || (action === "REPAIRED" ? !cause.trim() || !fix.trim() : action === "ASSIGN" ? !owner || !due : !text.trim())}
              onClick={() => (action === "REPAIRED" ? send("/repaired", { rootCause: cause, repairAction: fix }) : action === "ASSIGN" ? send("/owner", { ownerId: owner, dueDate: due }, "put")
                : action === "ESCALATE" ? send("/escalate", { level, reason: text }) : send("/wont-fix", { reason: text }))}>{t(`wf.issue.actions.${action}`)}</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function IssueItem({ issue, onOpenTask }: { issue: WfIssue; onOpenTask?: (id: string) => void }) {
  const { t, locale } = useI18n();
  const [form, setForm] = useState<Exclude<WfIssueAction, "START"> | null>(null);
  const run = useWfRun();
  return (
    <li className="space-y-1.5 p-3 text-sm" data-testid="wf-issue">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={issue.severity === "CRITICAL" ? "destructive" : "outline"}>{t(`wf.issue.severities.${issue.severity}`)}</Badge>
        <b>{t(`wf.issue.codes.${issue.errorCode}`)}</b>
        <StatusBadge status={TONE[issue.status]}>{t(`wf.issue.statuses.${issue.status}`)}</StatusBadge>
        {issue.escalation !== "NONE" && issue.status !== "CLOSED" && <span className="text-xs text-muted-foreground">{t(`wf.issue.escalations.${issue.escalation}`)}</span>}
        <span className="ml-auto text-xs text-muted-foreground">{issue.number}</span>
      </div>
      <p className="whitespace-pre-wrap">{issue.description}</p>
      {issue.rootCause && <p className="text-muted-foreground">{t("wf.issue.rootCause")}: {issue.rootCause} → {issue.repairAction}</p>}
      {issue.note && <p className="whitespace-pre-wrap text-muted-foreground">{issue.note}</p>}
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        {onOpenTask && <button type="button" className="underline" onClick={() => onOpenTask(issue.taskId)}>{issue.taskNumber} · {issue.taskName}</button>}
        <span>{t(`wf.issue.detected.${issue.detectedAt}`)} · {issue.detectedByName}</span>
        <span>{t("wf.issue.owner")}: {issue.ownerName}</span>
        <span className={issue.overdue ? "font-medium text-destructive" : undefined}>{t("wf.issue.due")}: {formatDate(issue.dueDate, locale)}{issue.overdue && ` · ${t("wf.flags.OVERDUE")}`}</span>
        <span>{t("wf.issue.days", { count: issue.daysOpen })}</span>
        {issue.recheckByName && <span>{t("wf.issue.recheckBy", { name: issue.recheckByName })}</span>}
      </p>
      {issue.actions.length > 0 && <div className="flex flex-wrap gap-2 pt-1">{issue.actions.map((a, n) => (
        <Button key={a} size="sm" variant={n === 0 && (a === "REPAIRED" || a === "RECHECK") ? "default" : "outline"} disabled={run.isPending}
          onClick={() => (a === "START" ? run.mutate({ path: `/issues/${issue.id}/start` }) : setForm(a))}>{t(`wf.issue.actions.${a}`)}</Button>))}</div>}
      {form && <IssueDialog issue={issue} action={form} onClose={() => setForm(null)} />}
    </li>
  );
}

/** Issues of one task, inside its sheet. */
export function TaskIssues({ taskId, onReport }: { taskId: string; onReport?: () => void }) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const q = useQuery({ queryKey: key("workflow", "issues", "task", taskId), queryFn: () => api.get<WfIssue[]>("/api/v1/workflow/issues", { query: { taskId } }) });
  const list = [...(q.data ?? [])].sort((a, b) => Number(!!a.closedOn) - Number(!!b.closedOn));
  return (
    <section>
      <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-medium">{t("nav.wfIssues")} ({list.length})</h3>
        {onReport && <Button size="sm" variant="outline" onClick={onReport}>{t("wf.issue.report")}</Button>}</div>
      {list.length > 0 && <ul className="divide-y rounded-md border">{list.map((i) => <IssueItem key={i.id} issue={i} />)}</ul>}
    </section>
  );
}

export function IssuesView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const [closed, setClosed] = useState(false);
  const [mine, setMine] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [task, setTask] = useState<string | null>(null);
  const q = useQuery({ queryKey: key("workflow", "issues", closed, mine), queryFn: () => api.get<WfIssue[]>("/api/v1/workflow/issues", { query: { closed, mine } }) });
  return (
    <div>
      <PageHeader title={t("wf.issue.title")} description={t("wf.issue.subtitle")} actions={can("workflow:update") && <Button onClick={() => setReporting(true)} data-testid="report-issue"><Plus className="size-4" />{t("wf.issue.report")}</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex gap-2" role="group">{[false, true].map((v) => <Button key={String(v)} size="sm" aria-pressed={closed === v} variant={closed === v ? "default" : "outline"} onClick={() => setClosed(v)}>{t(v ? "wf.issue.closedTab" : "wf.issue.open")}</Button>)}</div>
        <div className="flex items-center gap-2"><Switch id="wi-mine" checked={mine} onCheckedChange={setMine} /><Label htmlFor="wi-mine">{t("wf.issue.mine")}</Label></div>
      </div>
      <Card className="gap-0 py-0">
        {q.isPending ? <TableSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : q.data.length === 0 ? <EmptyState title={t("wf.issue.none")} />
          : <ul className="divide-y">{q.data.map((i) => <IssueItem key={i.id} issue={i} onOpenTask={setTask} />)}</ul>}
      </Card>
      {reporting && <ReportIssueDialog onClose={() => setReporting(false)} />}
      <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
    </div>
  );
}
