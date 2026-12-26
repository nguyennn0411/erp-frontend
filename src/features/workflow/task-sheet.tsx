"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";

import { TextField } from "@/components/common/form-field";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfAction, WfDecision, WfDepartment, WfNewIssue, WfTask, WfTaskDetail } from "@/types/api";

import { EnumSelect, IdSelect, isoDate } from "../hr/shared";
import { HandoffDialog, TaskHandoffs } from "./handoffs";
import { blockingIssues, IssueEditor, ReportIssueDialog, TaskIssues, validIssues } from "./issues";
import { Deadline, DEPARTMENTS, NEEDS_C2, TaskCard, useWfProducts, useWfTeam, WfStatusBadge } from "./shared";

const TASK_TYPES = ["PRODUCT_INTAKE", "RESEARCH", "STRATEGY", "COPY", "SCRIPT", "CREATIVE_BRIEF", "IMAGE", "VIDEO", "WEB_SETUP", "PRODUCT_LISTING", "WEB_PUBLISH",
  "TRACKING", "ADS_SETUP", "ADS_LAUNCH", "ADS_OPTIMIZE", "REPORT", "QC", "HANDOFF", "REPAIR", "DOCUMENT", "OTHER"] as const;
const PRIORITIES = ["P1", "P2", "P3", "P4"] as const;

function useOpenTasks(enabled: boolean) {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("workflow", "tasks", "open"), queryFn: () => api.get<WfTask[]>("/api/v1/workflow/tasks"), enabled });
}

export function LongText({ id, label, value, onChange, rows = 3 }: { id: string; label: string; value: string; onChange: (v: string) => void; rows?: number }) {
  return <Field><FieldLabel htmlFor={id}>{label}</FieldLabel><Textarea id={id} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} /></Field>;
}

/** Create a task, or edit an open one. Mounted only while open, so its state starts from the task each time. */
export function TaskFormDialog({ task, productId, onClose, onSaved }: { task?: WfTask; productId?: string; onClose: () => void; onSaved: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const team = useWfTeam();
  const products = useWfProducts();
  const openTasks = useOpenTasks(true);
  const [department, setDepartment] = useState<WfDepartment>(task?.department ?? "CNT");
  const [product, setProduct] = useState<string | null>(task?.productId ?? productId ?? null);
  const [f, setF] = useState({
    name: task?.name ?? "", sopRef: task?.sopRef ?? "", taskType: (task?.taskType ?? "OTHER") as (typeof TASK_TYPES)[number], priority: task?.priority ?? "P2" as WfTask["priority"],
    assigneeId: task?.assigneeId ?? null as string | null, reviewerId: task?.reviewerId ?? null as string | null, approverId: task?.approverId ?? null as string | null,
    startDate: task?.startDate ?? isoDate(new Date()), deadline: task?.deadline ?? "", dependsOnId: task?.dependsOnId ?? null as string | null, notes: task?.notes ?? "",
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const people = (team.data?.members ?? []).filter((m) => m.active);
  const option = (m: (typeof people)[number]) => ({ id: m.userId, label: `${m.name} (${t(`wf.roles.${m.roleCode}`)})` });
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, department, productId: product, notes: f.notes || null, version: task?.version };
      return task ? api.put<WfTaskDetail>(`/api/v1/workflow/tasks/${task.id}`, body) : api.post<WfTaskDetail>("/api/v1/workflow/tasks", body);
    },
    onSuccess: (d) => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("workflow") }); onSaved(d.task.id); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const chosen = products.data?.find((p) => p.id === product);
  const needsProduct = NEEDS_C2.includes(department);
  const valid = f.name.trim() && f.sopRef.trim() && f.assigneeId && f.reviewerId && f.startDate && f.deadline >= f.startDate && (product || !needsProduct);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{task ? `${t("wf.editTask")} ${task.number}` : t("wf.newTask")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <TextField id="wt-name" label={t("wf.name")} value={f.name} onChange={(e) => set({ name: e.target.value })} />
          {!task && (
            <div className="grid gap-3 sm:grid-cols-2">
              <EnumSelect id="wt-dept" label={t("wf.department")} value={department} values={DEPARTMENTS} labelOf={(v) => t(`wf.departments.${v}`)} onChange={setDepartment} />
              <IdSelect id="wt-product" label={t("wf.product")} value={product} onChange={setProduct} noneLabel={t("wf.noProduct")}
                options={(products.data ?? []).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))} />
            </div>
          )}
          {!task && needsProduct && chosen && chosen.c2Status !== "HANDOFF_COMPLETE" && <p className="text-sm text-amber-700 dark:text-amber-400" data-testid="will-block">{t("wf.willBlock")}</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField id="wt-sop" label={t("wf.sop")} placeholder="MKT-C02" value={f.sopRef} onChange={(e) => set({ sopRef: e.target.value })} />
            <EnumSelect id="wt-type" label={t("wf.type")} value={f.taskType} values={TASK_TYPES} labelOf={(v) => t(`wf.taskTypes.${v}`)} onChange={(v) => set({ taskType: v })} />
            <EnumSelect id="wt-priority" label={t("wf.priority")} value={f.priority} values={PRIORITIES} labelOf={(v) => v} onChange={(v) => set({ priority: v })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <IdSelect id="wt-assignee" label={t("wf.assignee")} value={f.assigneeId} onChange={(v) => set({ assigneeId: v })} noneLabel="—" options={people.map(option)} />
            <IdSelect id="wt-reviewer" label={t("wf.reviewer")} value={f.reviewerId} onChange={(v) => set({ reviewerId: v })} noneLabel="—"
              options={people.filter((m) => m.canReview && m.userId !== f.assigneeId).map(option)} />
            <IdSelect id="wt-approver" label={t("wf.approver")} value={f.approverId} onChange={(v) => set({ approverId: v })} noneLabel={t("wf.anyApprover")}
              options={people.filter((m) => m.canApprove && m.userId !== f.assigneeId).map(option)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="wt-start" type="date" label={t("wf.start")} value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} />
            <TextField id="wt-deadline" type="date" min={f.startDate} label={t("wf.deadline")} value={f.deadline} onChange={(e) => set({ deadline: e.target.value })} />
          </div>
          <IdSelect id="wt-dep" label={t("wf.dependsOn")} value={f.dependsOnId} onChange={(v) => set({ dependsOnId: v })} noneLabel={t("wf.noDependency")}
            options={[...(task?.dependsOnId && !openTasks.data?.some((x) => x.id === task.dependsOnId) ? [{ id: task.dependsOnId, label: task.dependsOnNumber ?? "" }] : []),
              ...(openTasks.data ?? []).filter((x) => x.id !== task?.id).map((x) => ({ id: x.id, label: `${x.number} · ${x.name}` }))]} />
          <LongText id="wt-notes" label={t("wf.notes")} rows={2} value={f.notes} onChange={(v) => set({ notes: v })} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()} data-testid="save-wf-task">{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type FormAction = Exclude<WfAction, "START" | "UNBLOCK" | "EDIT" | "HANDOFF">;
const ENDPOINT: Record<WfAction, string> = { START: "start", SUBMIT: "submit", BLOCK: "block", UNBLOCK: "unblock", QC: "qc", APPROVE: "decision", RECEIVE: "receive", CANCEL: "cancel", EDIT: "", HANDOFF: "" };

/** The form of one action on a task; fields depend on the action. */
function ActionDialog({ task, action, busy, onClose, onRun }: {
  task: WfTask; action: FormAction; busy: boolean; onClose: () => void; onRun: (action: WfAction, body: Record<string, unknown>) => void;
}) {
  const { t } = useI18n();
  const openTasks = useOpenTasks(action === "BLOCK");
  const [link, setLink] = useState(task.outputLink ?? "");
  const [version, setVersion] = useState(`V${String(task.revisionCount + 1).padStart(2, "0")}`);
  const [checklist, setChecklist] = useState("");
  const [counts, setCounts] = useState({ critical: "0", major: "0", minor: "0" });
  const [text, setText] = useState("");
  const [found, setFound] = useState<WfNewIssue[]>([]);
  const [evidence, setEvidence] = useState("");
  const [decision, setDecision] = useState<WfDecision>("APPROVED");
  const [kind, setKind] = useState<"TASK" | "EXTERNAL">("EXTERNAL");
  const [dep, setDep] = useState<string | null>(task.dependsOnId);
  const n = { critical: Number(counts.critical || 0), major: Number(counts.major || 0), minor: Number(counts.minor || 0) };
  const checks = action === "QC" || action === "APPROVE" || action === "RECEIVE";
  const fails = checks ? blockingIssues(found) : n.critical + n.major > 0;
  const decides = action === "APPROVE" || action === "RECEIVE";
  const textRequired = action === "BLOCK" || action === "CANCEL" || (decides && decision !== "APPROVED" && !fails);
  const valid = (!textRequired || text.trim()) && (!checks || validIssues(found)) && (action !== "SUBMIT" || (link.trim() && /^V\d/.test(version) && !fails))
    && (action !== "BLOCK" || kind === "EXTERNAL" || dep) && !(decides && decision === "APPROVED" && fails);
  const run = () => {
    if (action === "CANCEL") onRun(action, { reason: text });
    else if (action === "BLOCK") onRun(action, { kind, reason: text, dependsOnId: kind === "TASK" ? dep : null });
    else if (action === "SUBMIT") onRun(action, { outputLink: link, outputVersion: version, checklist: checklist || null, ...n, comments: text || null });
    else onRun(action, { minor: n.minor, issues: found, checklist: checklist || null, comments: text || null, evidence: evidence || null, decision: decides ? decision : null });
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t(`wf.actions.${action}`)}</DialogTitle><DialogDescription>{task.number} · {task.name}</DialogDescription></DialogHeader>
        <FieldGroup>
          {action === "BLOCK" && (
            <>
              <EnumSelect id="wa-kind" label={t("wf.blockKind")} value={kind} values={["EXTERNAL", "TASK"] as const} labelOf={(v) => t(`wf.blockedKinds.${v}`)} onChange={setKind} />
              {kind === "TASK" && <IdSelect id="wa-dep" label={t("wf.dependsOn")} value={dep} onChange={setDep} noneLabel="—"
                options={(openTasks.data ?? []).filter((x) => x.id !== task.id && x.status !== "APPROVED").map((x) => ({ id: x.id, label: `${x.number} · ${x.name}` }))} />}
            </>
          )}
          {action === "SUBMIT" && (
            <div className="grid gap-3 sm:grid-cols-[1fr_7rem]">
              <TextField id="wa-link" label={t("wf.outputLink")} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
              <TextField id="wa-version" label={t("wf.version")} value={version} onChange={(e) => setVersion(e.target.value.toUpperCase())} />
            </div>
          )}
          {decides && <EnumSelect id="wa-decision" label={t("wf.decision")} value={decision} onChange={setDecision} labelOf={(v) => t(`wf.decisions.${v}`)}
            values={action === "APPROVE" ? ["APPROVED", "REVISION_REQUIRED", "ON_HOLD", "REJECTED"] as const : ["APPROVED", "REVISION_REQUIRED"] as const} />}
          {(checks || action === "SUBMIT") && (
            <>
              {action === "SUBMIT" && <p className="text-sm font-medium">{t("wf.selfCheck")}</p>}
              {checks && <IssueEditor value={found} onChange={setFound} />}
              <div className={checks ? undefined : "grid grid-cols-3 gap-3"}>
                {(checks ? ["minor"] as const : ["critical", "major", "minor"] as const).map((k) => (
                  <TextField key={k} id={`wa-${k}`} label={t(checks ? "wf.issue.minorRemarks" : `wf.${k}`)} inputMode="numeric" value={counts[k]} onChange={(e) => setCounts((c) => ({ ...c, [k]: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) }))} />
                ))}
              </div>
              <FieldDescription>{t("wf.resultPreview")}: <b>{t(`wf.results.${fails ? "FAIL" : n.minor + found.length > 0 ? "PASS_WITH_MINOR" : "PASS"}`)}</b></FieldDescription>
              <TextField id="wa-checklist" label={`${t("wf.checklist")} (${t("common.optional").toLowerCase()})`} placeholder="F13, F17…" value={checklist} onChange={(e) => setChecklist(e.target.value)} />
            </>
          )}
          {checks && <TextField id="wa-evidence" label={`${t("wf.evidence")} (${t("common.optional").toLowerCase()})`} value={evidence} onChange={(e) => setEvidence(e.target.value)} />}
          <LongText id="wa-text" label={`${action === "BLOCK" || action === "CANCEL" ? t("wf.reason") : t("wf.comments")}${textRequired ? "" : ` (${t("common.optional").toLowerCase()})`}`} value={text} onChange={setText} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.close")}</Button>
          <Button variant={action === "CANCEL" ? "destructive" : "default"} disabled={!valid || busy} onClick={run} data-testid="run-action">{t(`wf.actions.${action}`)}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const Info = ({ label, children }: { label: string; children: React.ReactNode }) => <div><dt className="text-xs text-muted-foreground">{label}</dt><dd>{children}</dd></div>;

/** Task detail: people, output, what blocks it, every check so far, and the actions the current user may take. */
export function TaskSheet({ taskId, onClose, onOpen }: { taskId: string | null; onClose: () => void; onOpen: (id: string) => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [handing, setHanding] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { can } = useSession();
  const q = useQuery({ queryKey: key("workflow", "task", taskId), queryFn: () => api.get<WfTaskDetail>(`/api/v1/workflow/tasks/${taskId}`), enabled: !!taskId });
  const run = useMutation({
    mutationFn: ({ action, body }: { action: WfAction; body?: Record<string, unknown> }) => api.post<WfTaskDetail>(`/api/v1/workflow/tasks/${taskId}/${ENDPOINT[action]}`, body),
    onSuccess: () => { setForm(null); void qc.invalidateQueries({ queryKey: key("workflow") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const d = q.data;
  const x = d?.task;
  const press = (a: WfAction) => {
    if (a === "EDIT") setEditing(true);
    else if (a === "HANDOFF") setHanding(true);
    else if (a === "START" || a === "UNBLOCK") run.mutate({ action: a });
    else setForm(a);
  };
  return (
    <Sheet open={!!taskId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{x?.name ?? t("common.loading")}</SheetTitle>
          {x && <SheetDescription>{x.number} · {t(`wf.departments.${x.department}`)}{x.productCode && ` · ${x.productCode}`}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {q.isPending ? <TableSkeleton rows={4} /> : q.error ? <ErrorState error={q.error} /> : d && x && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <WfStatusBadge status={x.status} /><Badge variant="outline">{x.priority}</Badge>
                {x.onTime !== null && <Badge variant={x.onTime ? "outline" : "destructive"}>{t(x.onTime ? "wf.onTime" : "wf.late")}</Badge>}
              </div>
              {x.status === "BLOCKED" && x.blockedKind && (
                <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"><b>{t(`wf.blockedKinds.${x.blockedKind}`)}</b>{x.blockedKind === "TASK" && ` ${x.dependsOnNumber}`}: {x.blockedReason}</p>
              )}
              {x.actions.length > 0 && (
                <div className="flex flex-wrap gap-2" data-testid="wf-actions">
                  {x.actions.map((a, i) => <Button key={a} size="sm" disabled={run.isPending} onClick={() => press(a)}
                    variant={a === "CANCEL" ? "ghost" : i === 0 && a !== "EDIT" && a !== "BLOCK" ? "default" : "outline"}>{t(`wf.actions.${a}`)}</Button>)}
                </div>
              )}
              <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <Info label={t("wf.assignee")}>{x.assigneeName}</Info>
                <Info label={t("wf.reviewer")}>{x.reviewerName}</Info>
                <Info label={t("wf.approver")}>{x.approverName ?? t("wf.anyApprover")}</Info>
                <Info label={t("wf.start")}>{formatDate(x.startDate, locale)}</Info>
                <Info label={t("wf.deadline")}><Deadline task={x} /></Info>
                <Info label={t("wf.revisions")}>{x.revisionCount}</Info>
                <Info label={t("wf.sop")}>{x.sopRef}</Info>
                <Info label={t("wf.type")}>{tDynamic(`wf.taskTypes.${x.taskType}`, x.taskType)}</Info>
                {x.dependsOnId && <Info label={t("wf.dependsOn")}><button type="button" className="underline" onClick={() => onOpen(x.dependsOnId!)}>{x.dependsOnNumber}</button>{x.dependsOnStatus && ` · ${t(`wf.statuses.${x.dependsOnStatus}`)}`}</Info>}
              </dl>
              {x.outputLink && (
                <p className="text-sm">{t("wf.output")} {x.outputVersion}: {/^https?:\/\//.test(x.outputLink)
                  ? <a className="inline-flex items-center gap-1 break-all underline" href={x.outputLink} target="_blank" rel="noreferrer">{x.outputLink}<ExternalLink className="size-3.5 shrink-0" /></a> : x.outputLink}</p>
              )}
              {x.notes && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{x.notes}</p>}
              <TaskHandoffs task={x} />
              <TaskIssues taskId={x.id} onReport={can("workflow:update") && x.status !== "CANCELLED" ? () => setReporting(true) : undefined} />
              <section>
                <h3 className="mb-2 text-sm font-medium">{t("wf.history")}</h3>
                {d.logs.length === 0 ? <p className="text-sm text-muted-foreground">{t("wf.noHistory")}</p> : (
                  <ul className="divide-y text-sm">
                    {[...d.logs].reverse().map((l) => (
                      <li key={l.id} className="py-2" data-testid="qc-log">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <b>{t(`wf.levels.${l.level}`)}</b> {l.versionRef}
                          <Badge variant={l.result === "FAIL" ? "destructive" : "outline"}>{l.decision ? t(`wf.decisions.${l.decision}`) : t(`wf.results.${l.result}`)}</Badge>
                          <span className="text-xs text-muted-foreground">{l.reviewerName} · {formatDateTime(l.createdAt, locale)} · {l.number}</span>
                        </div>
                        {l.critical + l.major + l.minor > 0 && <p className="text-xs">{t("wf.errors")}: {l.critical} / {l.major} / {l.minor}</p>}
                        {l.comments && <p className="mt-0.5 whitespace-pre-wrap">{l.comments}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {d.dependents.length > 0 && (
                <section><h3 className="mb-2 text-sm font-medium">{t("wf.waiting")}</h3><div className="space-y-2">{d.dependents.map((w) => <TaskCard key={w.id} task={w} onOpen={onOpen} showStatus />)}</div></section>
              )}
            </>
          )}
        </div>
        {x && form && <ActionDialog key={form + x.version} task={x} action={form} busy={run.isPending} onClose={() => setForm(null)} onRun={(action, body) => run.mutate({ action, body })} />}
        {x && handing && <HandoffDialog task={x} onClose={() => setHanding(false)} />}
        {x && reporting && <ReportIssueDialog taskId={x.id} onClose={() => setReporting(false)} />}
        {x && editing && <TaskFormDialog task={x} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      </SheetContent>
    </Sheet>
  );
}
