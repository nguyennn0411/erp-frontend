"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ExternalLink } from "lucide-react";

import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldDescription, FieldGroup } from "@/components/ui/field";
import { api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfDepartment, WfHandoff, WfHandoffCode, WfNewIssue, WfTask } from "@/types/api";

import { EnumSelect, IdSelect, StatusBadge } from "../hr/shared";
import { blockingIssues, IssueEditor, validIssues } from "./issues";
import { useWfRun, useWfTeam } from "./shared";
import { TaskSheet } from "./task-sheet";

/** SYS-05 matrix (the API enforces it too). */
const ROUTES: Record<WfHandoffCode, [WfDepartment, WfDepartment[]]> = {
  H01: ["RND", ["CNT"]], H02: ["RND", ["IMV"]], H03: ["RND", ["WEB"]], H04: ["RND", ["ADS"]], H05: ["CNT", ["IMV"]], H06: ["IMV", ["WEB"]], H07: ["IMV", ["ADS"]],
  H08: ["CNT", ["WEB"]], H09: ["CNT", ["ADS"]], H10: ["WEB", ["ADS"]], H11: ["WEB", ["FUL"]], H12: ["ADS", ["CNT", "IMV", "WEB", "RND", "FUL"]],
};
const TONE: Record<WfHandoff["status"], string> = { SENT: "SUBMITTED", ACCEPTED: "APPROVED", RETURNED: "REJECTED", SUPERSEDED: "DRAFT", WITHDRAWN: "INACTIVE" };
const CHECKS = [1, 2, 3, 4, 5, 6, 7] as const;

const Tick = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) => (
  <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={checked} onCheckedChange={(v) => onChange(!!v)} /><span>{children}</span></label>
);

/** Hands an approved output to another department; {@code previous} pre-fills a repeated hand-off. */
export function HandoffDialog({ task, previous, onClose }: { task: Pick<WfTask, "id" | "number" | "name" | "department" | "outputLink" | "outputVersion">; previous?: WfHandoff; onClose: () => void }) {
  const { t } = useI18n();
  const { user } = useSession();
  const team = useWfTeam();
  const codes = (Object.keys(ROUTES) as WfHandoffCode[]).filter((c) => ROUTES[c][0] === task.department);
  const [code, setCode] = useState<WfHandoffCode>(previous?.code ?? codes[0]);
  const [to, setTo] = useState<WfDepartment>(previous?.toDepartment ?? ROUTES[code][1][0]);
  const [receiver, setReceiver] = useState<string | null>(previous?.receiverId ?? null);
  const [parts, setParts] = useState<number[]>([]);
  const [f, setF] = useState({ link: previous?.link ?? task.outputLink ?? "", quantity: previous?.quantity ?? "", limitations: previous?.limitations ?? "", dueDate: "" });
  const run = useWfRun(onClose);
  const required = t(`wf.handoff.parts.${code}`).split("|");
  const people = (team.data?.members ?? []).filter((m) => m.active && m.department === to && m.userId !== user?.id);
  // the only person of a department is the obvious receiver
  const chosen = receiver ?? (people.length === 1 ? people[0].userId : null);
  const pick = (c: WfHandoffCode) => { setCode(c); setTo(ROUTES[c][1][0]); setReceiver(null); setParts([]); };
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{t("wf.handoff.send")}</DialogTitle><DialogDescription>{task.number} · {task.name} · {task.outputVersion}</DialogDescription></DialogHeader>
        <FieldGroup>
          <EnumSelect id="ho-code" label={t("wf.handoff.code")} value={code} values={codes} labelOf={(v) => `${v} · ${t(`wf.handoff.codes.${v}`)}`} onChange={pick} />
          {code === "H11" && <p className="text-sm text-amber-700 dark:text-amber-400">{t("wf.handoff.h11Note")}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <EnumSelect id="ho-to" label={t("wf.handoff.to")} value={to} values={ROUTES[code][1]} labelOf={(v) => t(`wf.departments.${v}`)} onChange={(v) => { setTo(v); setReceiver(null); }} />
            <IdSelect id="ho-receiver" label={t("wf.handoff.receiver")} value={chosen} onChange={setReceiver} noneLabel="—" options={people.map((m) => ({ id: m.userId, label: m.name ?? "" }))} />
          </div>
          {team.data && people.length === 0 && <p className="text-sm text-destructive">{t("wf.handoff.noReceiver")}</p>}
          <fieldset className="space-y-2 rounded-md border p-3" data-testid="handoff-parts">
            <legend className="px-1 text-sm font-medium">{t("wf.handoff.required")}</legend>
            {required.map((x, n) => <Tick key={`${code}-${n}`} checked={parts.includes(n)} onChange={(v) => setParts((c) => (v ? [...c, n] : c.filter((i) => i !== n)))}>{x}</Tick>)}
          </fieldset>
          <TextField id="ho-link" label={t("wf.handoff.link")} value={f.link} onChange={(e) => setF({ ...f, link: e.target.value })} />
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
            <TextField id="ho-quantity" label={t("wf.handoff.quantity")} placeholder={t("wf.handoff.quantityHint")} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} />
            <TextField id="ho-due" type="date" label={t("wf.handoff.due")} title={t("wf.handoff.dueHint")} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} />
          </div>
          <TextField id="ho-limits" label={t("wf.handoff.limitations")} placeholder={t("wf.handoff.limitationsHint")} value={f.limitations} onChange={(e) => setF({ ...f, limitations: e.target.value })} />
          <FieldDescription>{t("wf.handoff.due")} — {t("wf.handoff.dueHint").toLowerCase()}</FieldDescription>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button data-testid="send-handoff" disabled={!chosen || parts.length < required.length || !f.link.trim() || !f.quantity.trim() || !f.limitations.trim() || run.isPending}
            onClick={() => run.mutate({ path: `/tasks/${task.id}/handoffs`, body: { ...f, dueDate: f.dueDate || null, code, toDepartment: to, receiverId: chosen, packageComplete: true } })}>{t("wf.handoff.send")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReceiptDialog({ handoff, onClose }: { handoff: WfHandoff; onClose: () => void }) {
  const { t } = useI18n();
  const [checks, setChecks] = useState<number[]>([]);
  const [issues, setIssues] = useState<WfNewIssue[]>([]);
  const [comments, setComments] = useState("");
  const run = useWfRun(onClose);
  const blocked = blockingIssues(issues);
  const send = (accept: boolean) => run.mutate({ path: `/handoffs/${handoff.id}/receipt`, body: { accept, passedChecks: checks, issues, comments: comments || null } });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>{t("wf.handoff.check")}</DialogTitle><DialogDescription>{handoff.number} · {handoff.taskName} · {handoff.versionRef}</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <HandoffFacts h={handoff} />
          <fieldset className="space-y-2 rounded-md border p-3" data-testid="receipt-checks">
            <legend className="px-1 text-sm font-medium">{t("wf.handoff.checksTitle")} ({checks.length}/7)</legend>
            {CHECKS.map((n) => <Tick key={n} checked={checks.includes(n)} onChange={(v) => setChecks((c) => (v ? [...c, n] : c.filter((i) => i !== n)))}>{t(`wf.handoff.checks.k${n}`)}</Tick>)}
          </fieldset>
          <IssueEditor value={issues} onChange={setIssues} />
          <TextField id="rc-comments" label={`${t("wf.comments")} (${t("common.optional").toLowerCase()})`} value={comments} onChange={(e) => setComments(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("wf.handoff.returnHint")}</p>
        </div>
        <DialogFooter>
          <Button variant="destructive" disabled={!blocked || !validIssues(issues) || run.isPending} onClick={() => send(false)}>{t("wf.handoff.return")}</Button>
          <Button disabled={checks.length < 7 || blocked || !validIssues(issues) || run.isPending} onClick={() => send(true)} data-testid="accept-handoff">{t("wf.handoff.accept")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HandoffFacts({ h }: { h: WfHandoff }) {
  const { t } = useI18n();
  return (
    <div className="space-y-0.5 text-sm">
      <p>{t("wf.handoff.quantity")}: {h.quantity}</p>
      <p>{t("wf.handoff.limitations")}: {h.limitations}</p>
      {/^https?:\/\//.test(h.link) ? <a className="inline-flex items-center gap-1 break-all underline" href={h.link} target="_blank" rel="noreferrer">{h.link}<ExternalLink className="size-3.5 shrink-0" /></a> : <p className="break-all">{h.link}</p>}
    </div>
  );
}

function HandoffItem({ h, task, onOpenTask }: { h: WfHandoff; task?: WfTask; onOpenTask?: (id: string) => void }) {
  const { t, locale } = useI18n();
  const [form, setForm] = useState<"check" | "resend" | "withdraw" | null>(null);
  const run = useWfRun(() => setForm(null));
  const waiting = h.status === "SENT";
  return (
    <li className="space-y-1.5 p-3" data-testid="wf-handoff">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-mono text-xs text-muted-foreground">{h.code}</span>
        <b className="inline-flex items-center gap-1">{t(`wf.departments.${h.fromDepartment}`)}<ArrowRight className="size-3.5" />{t(`wf.departments.${h.toDepartment}`)}</b>
        <StatusBadge status={TONE[h.status]}>{t(`wf.handoff.statuses.${h.status}`)}</StatusBadge>
        <span className="ml-auto text-xs text-muted-foreground">{h.number}</span>
      </div>
      {onOpenTask && <button type="button" className="block text-left text-sm font-medium hover:underline" onClick={() => onOpenTask(h.taskId)}>{h.taskName}{h.productCode && ` · ${h.productCode}`} · {h.versionRef}</button>}
      <HandoffFacts h={h} />
      {h.comments && <p className="text-sm text-muted-foreground">{h.comments}</p>}
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>{h.senderName} → {h.receiverName}</span><span>{formatDateTime(h.sentAt, locale)}</span>
        {waiting && <span className={h.overdue ? "font-medium text-destructive" : undefined}>{t("wf.handoff.due")}: {formatDate(h.dueDate, locale)}{h.overdue && ` · ${t("wf.flags.OVERDUE")}`}</span>}
        {h.attempt > 1 && <span>{t("wf.handoff.attempt", { count: h.attempt })}</span>}
      </p>
      {h.actions.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {h.actions.includes("ACCEPT") && <Button size="sm" onClick={() => setForm("check")}>{t("wf.handoff.check")}</Button>}
          {h.actions.includes("RESEND") && <Button size="sm" onClick={() => setForm("resend")}>{t("wf.handoff.resend")}</Button>}
          {h.actions.includes("WITHDRAW") && <Button size="sm" variant="outline" onClick={() => setForm("withdraw")}>{t("wf.handoff.withdraw")}</Button>}
        </div>
      )}
      {form === "check" && <ReceiptDialog handoff={h} onClose={() => setForm(null)} />}
      {form === "resend" && <HandoffDialog previous={h} onClose={() => setForm(null)}
        task={task ?? { id: h.taskId, number: h.taskNumber, name: h.taskName, department: h.fromDepartment, outputLink: h.link, outputVersion: null }} />}
      {form === "withdraw" && (
        <Dialog open onOpenChange={(o) => { if (!o) setForm(null); }}><DialogContent>
          <DialogHeader><DialogTitle>{t("wf.handoff.withdraw")} {h.number}</DialogTitle><DialogDescription>{t("wf.handoff.withdrawHint")}</DialogDescription></DialogHeader>
          <DialogFooter><Button variant="outline" onClick={() => setForm(null)}>{t("common.cancel")}</Button><Button disabled={run.isPending} onClick={() => run.mutate({ path: `/handoffs/${h.id}/withdraw` })}>{t("wf.handoff.withdraw")}</Button></DialogFooter>
        </DialogContent></Dialog>
      )}
    </li>
  );
}

/** Hand-offs of one task, inside its sheet. */
export function TaskHandoffs({ task }: { task: WfTask }) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const q = useQuery({ queryKey: key("workflow", "handoffs", "task", task.id), queryFn: () => api.get<WfHandoff[]>("/api/v1/workflow/handoffs", { query: { taskId: task.id } }) });
  if (!q.data?.length) return null;
  return <section><h3 className="mb-2 text-sm font-medium">{t("nav.wfHandoffs")} ({q.data.length})</h3><ul className="divide-y rounded-md border">{q.data.map((h) => <HandoffItem key={h.id} h={h} task={task} />)}</ul></section>;
}

export function HandoffsView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const { user } = useSession();
  const [tab, setTab] = useState<"toReceive" | "sentByMe" | "allWaiting" | "history">("toReceive");
  const [task, setTask] = useState<string | null>(null);
  const mine = tab === "toReceive" || tab === "sentByMe";
  const history = tab === "history" || tab === "sentByMe";
  const q = useQuery({ queryKey: key("workflow", "handoffs", mine, history), queryFn: () => api.get<WfHandoff[]>("/api/v1/workflow/handoffs", { query: { mine, history } }) });
  const list = (q.data ?? []).filter((h) => (tab === "toReceive" ? h.receiverId === user?.id : tab === "sentByMe" ? h.senderId === user?.id : true));
  return (
    <div>
      <PageHeader title={t("wf.handoff.title")} description={t("wf.handoff.subtitle")} />
      <div className="mb-4 flex flex-wrap gap-2" role="group">
        {(["toReceive", "sentByMe", "allWaiting", "history"] as const).map((v) => <Button key={v} size="sm" aria-pressed={tab === v} variant={tab === v ? "default" : "outline"} onClick={() => setTab(v)}>{t(`wf.handoff.${v}`)}</Button>)}
      </div>
      <Card className="gap-0 py-0">
        {q.isPending ? <TableSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : list.length === 0 ? <EmptyState title={t("wf.handoff.none")} />
          : <ul className="divide-y">{list.map((h) => <HandoffItem key={h.id} h={h} onOpenTask={setTask} />)}</ul>}
      </Card>
      <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
    </div>
  );
}
