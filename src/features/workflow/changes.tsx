"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";

import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfChange, WfChangeKind, WfDataUser, WfDepartment, WfImpact } from "@/types/api";

import { EnumSelect, IdSelect, StatusBadge } from "../hr/shared";
import { DEPARTMENTS, useWfProducts, useWfRun, useWfTeam, WfStatusBadge } from "./shared";
import { TaskSheet } from "./task-sheet";

const KINDS: WfChangeKind[] = ["PRICE", "SKU", "SPEC", "IMAGE", "CONTENT"];
const IMPACTS: WfImpact[] = ["YES", "CHECK", "NO"];
const TONE: Record<WfChange["status"], string> = { PROPOSED: "SUBMITTED", APPROVED: "APPROVED", REJECTED: "REJECTED", WITHDRAWN: "INACTIVE" };
type Line = { impact: WfImpact; note: string; assigneeId: string | null; deadline: string };
const EMPTY: Line = { impact: "YES", note: "", assigneeId: null, deadline: "" };

function useChanges(productId?: string) {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("workflow", "changes", productId ?? "all"), queryFn: () => api.get<WfChange[]>("/api/v1/workflow/changes", { query: { productId } }) });
}

/** Members may announce changes to their own department's data, managers to any. */
function useMySource() {
  const { user, can } = useSession();
  const team = useWfTeam();
  const me = team.data?.members.find((m) => m.userId === user?.id && m.active);
  const manage = can("workflow:manage");
  const own = me && me.department !== "SYS" ? me.department : null;
  return { allowed: !!me && can("workflow:update") && (manage || !!own), sources: manage ? DEPARTMENTS.filter((d) => d !== "SYS") : own ? [own] : [], own };
}

function ChangeDialog({ productId, onClose }: { productId?: string; onClose: () => void }) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const { sources, own } = useMySource();
  const team = useWfTeam();
  const products = useWfProducts();
  const [product, setProduct] = useState<string | null>(productId ?? null);
  const [source, setSource] = useState<WfDepartment>(own ?? "RND");
  const [kind, setKind] = useState<WfChangeKind>("PRICE");
  const [live, setLive] = useState(false);
  const [f, setF] = useState({ description: "", oldValue: "", newValue: "", effectiveDate: "", versionRef: "", link: "" });
  const [lines, setLines] = useState<Partial<Record<WfDepartment, Line>>>({});
  const run = useWfRun(onClose);
  const users = useQuery({
    queryKey: key("workflow", "users", product, source), enabled: !!product, staleTime: 0,
    queryFn: () => api.get<WfDataUser[]>(`/api/v1/workflow/products/${product}/users`, { query: { source } }),
  });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const members = (d: WfDepartment) => (team.data?.members ?? []).filter((m) => m.active && m.department === d);
  // whoever received the hand-off or works on the product is the obvious person
  const line = (u: WfDataUser): Line => lines[u.department] ?? { ...EMPTY, assigneeId: u.people.find((p) => members(u.department).some((m) => m.userId === p)) ?? null };
  const edit = (u: WfDataUser, patch: Partial<Line>) => setLines((l) => ({ ...l, [u.department]: { ...line(u), ...patch } }));
  const list = users.data ?? [];
  const complete = list.length > 0 && list.every((u) => { const l = line(u); return !!l.note.trim() && (l.impact === "NO" || (!!l.assigneeId && !!l.deadline)); });
  const filled = f.description.trim() && f.oldValue.trim() && f.newValue.trim() && f.effectiveDate && f.versionRef.trim();
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("wf.change.new")}</DialogTitle><DialogDescription>{t("wf.change.newHint")}</DialogDescription></DialogHeader>
        <FieldGroup>
          {!productId && <IdSelect id="ch-product" label={t("wf.product")} value={product} onChange={(v) => { setProduct(v); setLines({}); }} noneLabel="—" options={(products.data ?? []).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <EnumSelect id="ch-source" label={t("wf.change.source")} value={source} values={sources} labelOf={(v) => t(`wf.departments.${v}`)} onChange={(v) => { setSource(v); setLines({}); }} />
            <EnumSelect id="ch-kind" label={t("wf.change.kind")} value={kind} values={KINDS} labelOf={(v) => t(`wf.change.kinds.${v}`)} onChange={setKind} />
          </div>
          <TextField id="ch-description" label={t("wf.change.description")} placeholder={t("wf.change.descriptionHint")} value={f.description} onChange={set("description")} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="ch-old" label={t("wf.change.oldValue")} value={f.oldValue} onChange={set("oldValue")} />
            <TextField id="ch-new" label={t("wf.change.newValue")} value={f.newValue} onChange={set("newValue")} />
            <TextField id="ch-date" type="date" label={t("wf.change.effective")} value={f.effectiveDate} onChange={set("effectiveDate")} />
            <TextField id="ch-version" label={t("wf.change.version")} placeholder="V02" value={f.versionRef} onChange={set("versionRef")} />
          </div>
          <TextField id="ch-link" label={`${t("wf.change.link")} (${t("common.optional").toLowerCase()})`} value={f.link} onChange={set("link")} />
          <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={live || kind === "PRICE"} disabled={kind === "PRICE"} onCheckedChange={(v) => setLive(!!v)} /><span>{t("wf.change.live")}</span></label>
        </FieldGroup>
        {product && (
          <section className="space-y-3" data-testid="change-parties">
            <h3 className="text-sm font-medium">{t("wf.change.parties")}</h3>
            {users.isPending ? <TableSkeleton rows={2} /> : users.error ? <ErrorState error={users.error} /> : list.length === 0 ? <p className="text-sm text-muted-foreground">{t("wf.change.nobody")}</p> : list.map((u) => {
              const l = line(u);
              const name = t(`wf.departments.${u.department}`);
              return (
                <div key={u.department} className="space-y-3 rounded-md border p-3" data-testid={`party-${u.department}`}>
                  <div><b className="text-sm">{name}</b><p className="text-xs text-muted-foreground">{t("wf.change.uses")}: {u.uses.join("; ")}</p></div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <EnumSelect id={`ch-impact-${u.department}`} label={t("wf.change.impact")} value={l.impact} values={IMPACTS} labelOf={(v) => t(`wf.change.impacts.${v}`)} onChange={(v) => edit(u, { impact: v })} />
                    {l.impact !== "NO" && <>
                      <IdSelect id={`ch-who-${u.department}`} label={t("wf.assignee")} value={l.assigneeId} onChange={(v) => edit(u, { assigneeId: v })} noneLabel="—" options={members(u.department).map((m) => ({ id: m.userId, label: m.name ?? "" }))} />
                      <TextField id={`ch-due-${u.department}`} type="date" label={t("wf.deadline")} value={l.deadline} onChange={(e) => edit(u, { deadline: e.target.value })} />
                    </>}
                  </div>
                  <TextField id={`ch-note-${u.department}`} label={t(l.impact === "NO" ? "wf.change.whyNot" : "wf.change.todo")} value={l.note} onChange={(e) => edit(u, { note: e.target.value })} />
                </div>
              );
            })}
          </section>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button data-testid="send-change" disabled={!filled || !complete || run.isPending} onClick={() => run.mutate({ path: `/products/${product}/changes`, body: {
            ...f, link: f.link || null, sourceDepartment: source, kind, liveImpact: live,
            parties: list.map((u) => { const l = line(u); return { department: u.department, ...l, assigneeId: l.impact === "NO" ? null : l.assigneeId, deadline: l.impact === "NO" ? null : l.deadline }; }) } })}>{t("wf.change.send")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ChangeItem({ c, showProduct, onOpenTask }: { c: WfChange; showProduct?: boolean; onOpenTask: (id: string) => void }) {
  const { t, locale } = useI18n();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const run = useWfRun(() => setRejecting(false));
  return (
    <li className="space-y-1.5 p-3" data-testid="wf-change">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <b>{t(`wf.change.kinds.${c.kind}`)}</b>
        {c.critical && <StatusBadge status="REJECTED">{t("wf.change.critical")}</StatusBadge>}
        <StatusBadge status={c.status === "APPROVED" && c.pending > 0 ? "IN_PROGRESS" : TONE[c.status]}>{c.status === "APPROVED" ? (c.pending > 0 ? t("wf.change.pending", { count: c.pending }) : t("wf.change.finished")) : t(`wf.change.statuses.${c.status}`)}</StatusBadge>
        <span className="ml-auto text-xs text-muted-foreground">{c.number}</span>
      </div>
      {showProduct && <p className="text-sm font-medium">{c.productCode} · {c.productName}</p>}
      <p className="flex flex-wrap items-center gap-x-1.5 text-sm">{c.description}: <span className="text-muted-foreground line-through">{c.oldValue}</span><ArrowRight className="size-3.5" /><b>{c.newValue}</b></p>
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        <span>{t("wf.change.effective")}: {formatDate(c.effectiveDate, locale)}</span><span>{c.versionRef}</span>
        {c.link && (/^https?:\/\//.test(c.link) ? <a className="inline-flex items-center gap-1 break-all underline" href={c.link} target="_blank" rel="noreferrer">{t("wf.change.link")}<ExternalLink className="size-3" /></a> : <span className="break-all">{c.link}</span>)}
        <span>{c.authorName} ({t(`wf.departments.${c.sourceDepartment}`)}) · {formatDateTime(c.createdAt, locale)}</span>
        {c.decidedByName && <span>{t(`wf.change.statuses.${c.status}`)}: {c.decidedByName}</span>}
      </p>
      {c.decisionNote && <p className="text-sm">{t("wf.reason")}: {c.decisionNote}</p>}
      <ul className="divide-y rounded-md border text-sm">
        {c.parties.map((p) => (
          <li key={p.department} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2.5 py-1.5">
            <b className="w-24 shrink-0">{t(`wf.departments.${p.department}`)}</b>
            <span className="shrink-0 text-muted-foreground">{t(`wf.change.impacts.${p.impact}`)}</span>
            <span className="min-w-40 flex-1 break-words">{p.note}{p.assigneeName && <span className="text-xs text-muted-foreground"> · {p.assigneeName}, {p.deadline && formatDate(p.deadline, locale)}</span>}</span>
            {p.taskId && p.taskStatus && <button type="button" className="inline-flex items-center gap-1.5 text-xs underline" onClick={() => onOpenTask(p.taskId!)}>{p.taskNumber}<WfStatusBadge status={p.taskStatus} /></button>}
          </li>
        ))}
      </ul>
      {c.actions.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {c.actions.includes("APPROVE") && <Button size="sm" disabled={run.isPending} onClick={() => run.mutate({ path: `/changes/${c.id}/approve` })}>{t("wf.change.approve")}</Button>}
          {c.actions.includes("REJECT") && <Button size="sm" variant="outline" onClick={() => setRejecting(true)}>{t("wf.change.reject")}</Button>}
          {c.actions.includes("WITHDRAW") && <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate({ path: `/changes/${c.id}/withdraw` })}>{t("wf.change.withdraw")}</Button>}
        </div>
      )}
      {rejecting && (
        <Dialog open onOpenChange={setRejecting}><DialogContent>
          <DialogHeader><DialogTitle>{t("wf.change.reject")} {c.number}</DialogTitle></DialogHeader>
          <TextField id="ch-reason" label={t("wf.reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <DialogFooter><Button disabled={!reason.trim() || run.isPending} onClick={() => run.mutate({ path: `/changes/${c.id}/reject`, body: { reason } })}>{t("common.confirm")}</Button></DialogFooter>
        </DialogContent></Dialog>
      )}
    </li>
  );
}

/** Changes of one product, inside its sheet. */
export function ProductChanges({ productId, onOpenTask }: { productId: string; onOpenTask: (id: string) => void }) {
  const { t } = useI18n();
  const [creating, setCreating] = useState(false);
  const { allowed } = useMySource();
  const q = useChanges(productId);
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-medium">{t("nav.wfChanges")} ({q.data?.length ?? 0})</h3>
        {allowed && <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus className="size-4" />{t("wf.change.new")}</Button>}</div>
      {!!q.data?.length && <ul className="divide-y rounded-md border">{q.data.map((c) => <ChangeItem key={c.id} c={c} onOpenTask={onOpenTask} />)}</ul>}
      {creating && <ChangeDialog productId={productId} onClose={() => setCreating(false)} />}
    </section>
  );
}

export function ChangesView() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"open" | "all">("open");
  const [creating, setCreating] = useState(false);
  const [task, setTask] = useState<string | null>(null);
  const { allowed } = useMySource();
  const q = useChanges();
  const list = (q.data ?? []).filter((c) => tab === "all" || c.status === "PROPOSED" || c.pending > 0);
  return (
    <div>
      <PageHeader title={t("wf.change.title")} description={t("wf.change.subtitle")} actions={allowed && <Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("wf.change.new")}</Button>} />
      <div className="mb-4 flex flex-wrap gap-2" role="group">
        {(["open", "all"] as const).map((v) => <Button key={v} size="sm" aria-pressed={tab === v} variant={tab === v ? "default" : "outline"} onClick={() => setTab(v)}>{t(`wf.change.${v}`)}</Button>)}
      </div>
      <Card className="gap-0 py-0">
        {q.isPending ? <TableSkeleton /> : q.error ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : list.length === 0 ? <EmptyState title={t("wf.change.none")} />
          : <ul className="divide-y">{list.map((c) => <ChangeItem key={c.id} c={c} showProduct onOpenTask={setTask} />)}</ul>}
      </Card>
      {creating && <ChangeDialog onClose={() => setCreating(false)} />}
      <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
    </div>
  );
}
