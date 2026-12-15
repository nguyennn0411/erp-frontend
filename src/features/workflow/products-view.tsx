"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Page, ProductRow, WfProductDetail, WfProductRow } from "@/types/api";

import { IdSelect, StatusBadge } from "../hr/shared";
import { TaskCard, useWfProducts, useWfTeam } from "./shared";
import { TaskFormDialog, TaskSheet } from "./task-sheet";

const C2_TONE = { PENDING: "DRAFT", SUBMITTED: "SUBMITTED", HANDOFF_COMPLETE: "COMPLETED" } as const;
type ItemKey = `i${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13}`;
type Item = WfProductDetail["items"][number];

function ProductDialog({ detail, onClose, onSaved }: { detail?: WfProductDetail; onClose: () => void; onSaved: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const team = useWfTeam();
  const [code, setCode] = useState(detail?.product.code ?? "");
  const [name, setName] = useState(detail?.product.name ?? "");
  const [erp, setErp] = useState<string | null>(detail?.erpProductId ?? null);
  const [owner, setOwner] = useState<string | null>(detail?.ownerUserId ?? null);
  const [launch, setLaunch] = useState(detail?.product.targetLaunch ?? "");
  const [note, setNote] = useState(detail?.note ?? "");
  const [search, setSearch] = useState("");
  const term = useDebounce(search, 300);
  const erpProducts = useQuery({ queryKey: key("products", "wf-options", term), queryFn: () => api.get<Page<ProductRow>>("/api/v1/products", { query: { q: term || undefined, size: 50, sort: "name,asc" } }) });
  const save = useMutation({
    mutationFn: () => {
      const body = { code, name, erpProductId: erp, ownerUserId: owner, targetLaunch: launch || null, note: note || null, version: detail?.version };
      return detail ? api.put<WfProductDetail>(`/api/v1/workflow/products/${detail.product.id}`, body) : api.post<WfProductDetail>("/api/v1/workflow/products", body);
    },
    onSuccess: (d) => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("workflow") }); onSaved(d.product.id); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const options = (erpProducts.data?.items ?? []).map((p) => ({ id: p.id, label: p.name }));
  if (detail?.erpProductId && !options.some((o) => o.id === detail.erpProductId)) options.unshift({ id: detail.erpProductId, label: detail.erpProductName ?? "" });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t(detail ? "wf.editProduct" : "wf.newProduct")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <TextField id="wp-code" label={t("wf.code")} placeholder="STK-01" disabled={!!detail} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            error={code && !/^[A-Z0-9_-]+$/.test(code) ? t("validation.code") : undefined} />
          <TextField id="wp-name" label={t("common.name")} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="space-y-2">
            <IdSelect id="wp-erp" label={t("wf.erpProduct")} value={erp} onChange={setErp} noneLabel={t("wf.noErpProduct")} options={options} />
            <Input aria-label={t("catalog.searchVariant")} placeholder={t("catalog.searchVariant")} value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <IdSelect id="wp-owner" label={t("wf.owner")} value={owner} onChange={setOwner} noneLabel="—" options={(team.data?.members ?? []).filter((m) => m.active).map((m) => ({ id: m.userId, label: m.name ?? "" }))} />
            <TextField id="wp-launch" type="date" label={t("wf.launch")} value={launch} onChange={(e) => setLaunch(e.target.value)} />
          </div>
          <TextField id="wp-note" label={t("wf.notes")} value={note} onChange={(e) => setNote(e.target.value)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={!/^[A-Z0-9_-]+$/.test(code) || !name.trim() || save.isPending} onClick={() => save.mutate()} data-testid="save-wf-product">{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** One C2 item. "Missing" must say what is missing, so it is saved together with its note. */
function C2Row({ item, busy, onSave }: { item: Item; busy: boolean; onSave: (status: Item["status"], note: string) => void }) {
  const { t } = useI18n();
  const [note, setNote] = useState(item.note ?? "");
  const k = `i${item.itemNo}` as ItemKey;
  const options: Item["status"][] = item.itemNo === 4 ? ["OK", "MISSING", "NA"] : ["OK", "MISSING"];
  return (
    <li className="grid gap-2 py-2.5 sm:grid-cols-[1fr_9rem] sm:items-start" data-testid={`c2-${item.itemNo}`}>
      <div>
        <p className="text-sm"><span className="font-mono text-xs text-muted-foreground">C2-{String(item.itemNo).padStart(2, "0")}</span> {t(`wf.c2Items.${k}`)} <span className="text-xs text-muted-foreground">[{t(`wf.c2Owners.${k}`)}]</span></p>
        {item.editable ? (
          <Input className="mt-1 h-8" aria-label={`${t("wf.itemNote")} C2-${item.itemNo}`} placeholder={t("wf.itemNote")} value={note} onChange={(e) => setNote(e.target.value)}
            onBlur={(e) => {
              // moving to this row's status buttons: that click saves the note together with the new status
              if (e.currentTarget.closest("li")?.contains(e.relatedTarget)) return;
              if (note !== (item.note ?? "") && (item.status !== "MISSING" || note.trim())) onSave(item.status, note); }} />
        ) : item.note && <p className="text-sm text-muted-foreground">{item.note}</p>}
      </div>
      {item.editable ? (
        <div className="flex gap-1 sm:justify-end" role="group" aria-label={`C2-${item.itemNo}`}>
          {options.map((s) => <Button key={s} size="sm" className="h-8 px-2" disabled={busy} aria-pressed={item.status === s} onClick={() => onSave(s, note)}
            variant={item.status !== s ? "outline" : s === "MISSING" ? "destructive" : "default"}>{s === "NA" ? "N/A" : t(`wf.itemStatuses.${s}`)}</Button>)}
        </div>
      ) : <Badge className="justify-self-start sm:justify-self-end" variant={item.status === "MISSING" ? "destructive" : "outline"}>{t(`wf.itemStatuses.${item.status}`)}</Badge>}
    </li>
  );
}

function GoLive({ d, busy, onSave }: { d: WfProductDetail; busy: boolean; onSave: (body: { web: boolean; ads: boolean; evidence: string }) => void }) {
  const { t } = useI18n();
  const [web, setWeb] = useState(d.webEligible);
  const [ads, setAds] = useState(d.adsEligible);
  const [evidence, setEvidence] = useState(d.c3Evidence ?? "");
  return (
    <section className="space-y-2 rounded-md border p-3">
      <h3 className="text-sm font-medium">{t("wf.goLive")}</h3>
      <p className="text-xs text-muted-foreground">{t("wf.goLiveHint")}</p>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2"><Checkbox disabled={!d.canGoLive} checked={web} onCheckedChange={(v) => { setWeb(!!v); if (!v) setAds(false); }} />{t("wf.web")}</label>
        <label className="flex items-center gap-2"><Checkbox disabled={!d.canGoLive || !web} checked={ads} onCheckedChange={(v) => setAds(!!v)} />{t("wf.ads")}</label>
      </div>
      {d.canGoLive ? (
        <div className="flex gap-2"><Input aria-label={t("wf.evidence")} placeholder={t("wf.evidence")} value={evidence} onChange={(e) => setEvidence(e.target.value)} />
          <Button variant="outline" disabled={busy || (web && !evidence.trim())} onClick={() => onSave({ web, ads, evidence })}>{t("common.save")}</Button></div>
      ) : d.c3Evidence && <p className="text-sm">{d.c3Evidence}</p>}
    </section>
  );
}

function ProductSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [task, setTask] = useState<string | null>(null);
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const [question, setQuestion] = useState("");
  const [askedTo, setAskedTo] = useState("R&D");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const q = useQuery({ queryKey: key("workflow", "product", id), queryFn: () => api.get<WfProductDetail>(`/api/v1/workflow/products/${id}`), enabled: !!id });
  const run = useMutation({
    mutationFn: ({ method, path, body }: { method: "put" | "post"; path: string; body?: unknown }) => api[method]<WfProductDetail>(`/api/v1/workflow${path}`, body),
    onSuccess: (d) => { qc.setQueryData(key("workflow", "product", id), d); void qc.invalidateQueries({ queryKey: key("workflow") }); setReopening(false); setReason(""); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const d = q.data;
  const base = `/products/${id}`;
  const canAsk = d?.items.some((i) => i.editable);
  return (
    <Sheet open={!!id} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{d ? `${d.product.code} · ${d.product.name}` : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{t(`wf.stages.${d.product.stage}`)} · {d.erpProductName ? `${d.erpProductName} (${t("wf.skuCount", { count: d.skuCount })})` : t("wf.noErpProduct")}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          {q.isPending ? <TableSkeleton rows={5} /> : q.error ? <ErrorState error={q.error} /> : d && (
            <>
              {can("workflow:manage") && <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => setEditing(true)}>{t("wf.editProduct")}</Button>
                <Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus className="size-4" />{t("wf.newTask")}</Button></div>}
              <section>
                <div className="mb-1 flex flex-wrap items-center gap-2"><h3 className="text-sm font-medium">{t("wf.c2Title")}</h3>
                  <StatusBadge status={C2_TONE[d.product.c2Status]}>{t(`wf.c2Statuses.${d.product.c2Status}`)} {d.product.c2Ok}/13</StatusBadge></div>
                <p className="text-xs text-muted-foreground">{[d.submittedByName && t("wf.submittedBy", { name: d.submittedByName }), d.approvedByName && t("wf.approvedBy", { name: d.approvedByName })].filter(Boolean).join(" · ")}</p>
                <ul className="divide-y">{d.items.map((i) => <C2Row key={`${i.itemNo}-${i.updatedAt}`} item={i} busy={run.isPending} onSave={(status, note) => run.mutate({ method: "put", path: `${base}/c2/${i.itemNo}`, body: { status, note: note || null } })} />)}</ul>
                {d.missing.length > 0 && <p className="mt-2 text-sm text-amber-700 dark:text-amber-400" data-testid="c2-missing">{t("wf.c2Missing")}: {d.missing.map((m) => (m === "NO_SKU" ? t("wf.noSku") : m === "OPEN_QUESTIONS" ? t("wf.hasQuestions") : m)).join(", ")}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {d.product.c2Status === "PENDING" && canAsk && <Button disabled={!d.canSubmit || run.isPending} onClick={() => run.mutate({ method: "post", path: `${base}/c2/submit` })}>{t("wf.submitC2")}</Button>}
                  {d.canApprove && <Button disabled={run.isPending} onClick={() => run.mutate({ method: "post", path: `${base}/c2/approve` })}>{t("wf.approveC2")}</Button>}
                  {d.canReopen && <Button variant="outline" onClick={() => setReopening(true)}>{t(d.product.c2Status === "SUBMITTED" ? "wf.rejectC2" : "wf.reopenC2")}</Button>}
                </div>
              </section>
              <section>
                <h3 className="mb-2 text-sm font-medium">{t("wf.questions")}</h3>
                {d.questions.length === 0 && <p className="text-sm text-muted-foreground">{t("wf.noQuestions")}</p>}
                <ul className="divide-y text-sm">
                  {d.questions.map((x) => (
                    <li key={x.id} className="space-y-1 py-2">
                      <p><b>{x.askedTo}:</b> {x.question}</p>
                      <p className="text-xs text-muted-foreground">{x.askedByName} · {formatDateTime(x.askedAt, locale)}</p>
                      {x.answer ? <p>→ {x.answer} <span className="text-xs text-muted-foreground">({x.answeredByName})</span></p> : canAsk && (
                        <div className="flex gap-2"><Input className="h-8" aria-label={`${t("wf.answer")}: ${x.question}`} value={answers[x.id] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [x.id]: e.target.value }))} />
                          <Button size="sm" variant="outline" disabled={!answers[x.id]?.trim() || run.isPending} onClick={() => run.mutate({ method: "post", path: `/questions/${x.id}/answer`, body: { answer: answers[x.id] } })}>{t("wf.answer")}</Button></div>
                      )}
                    </li>
                  ))}
                </ul>
                {canAsk && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Select value={askedTo} onValueChange={setAskedTo}><SelectTrigger className="w-32" aria-label={t("wf.askedTo")}><SelectValue /></SelectTrigger>
                      <SelectContent>{["R&D", "FF", "Quản lý"].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent></Select>
                    <Input className="min-w-48 flex-1" aria-label={t("wf.ask")} placeholder={t("wf.ask")} value={question} onChange={(e) => setQuestion(e.target.value)} />
                    <Button variant="outline" disabled={!question.trim() || run.isPending} onClick={() => run.mutate({ method: "post", path: `${base}/questions`, body: { question, askedTo } }, { onSuccess: () => setQuestion("") })}>{t("wf.ask")}</Button>
                  </div>
                )}
              </section>
              <GoLive key={`${d.version}`} d={d} busy={run.isPending} onSave={(body) => run.mutate({ method: "put", path: `${base}/go-live`, body })} />
              <section><h3 className="mb-2 text-sm font-medium">{t("wf.progress")} ({d.tasks.length})</h3>
                <div className="grid gap-2 sm:grid-cols-2">{d.tasks.length === 0 ? <p className="text-sm text-muted-foreground">{t("wf.noTasks")}</p> : d.tasks.map((x) => <TaskCard key={x.id} task={x} onOpen={setTask} showStatus />)}</div></section>
            </>
          )}
        </div>
        {d && editing && <ProductDialog detail={d} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />}
        {d && creating && <TaskFormDialog productId={d.product.id} onClose={() => setCreating(false)} onSaved={() => setCreating(false)} />}
        {d && reopening && (
          <Dialog open onOpenChange={setReopening}>
            <DialogContent>
              <DialogHeader><DialogTitle>{t(d.product.c2Status === "SUBMITTED" ? "wf.rejectC2" : "wf.reopenC2")}</DialogTitle>{d.product.c2Status === "HANDOFF_COMPLETE" && <DialogDescription>{t("wf.reopenHint")}</DialogDescription>}</DialogHeader>
              <TextField id="wp-reason" label={t("wf.reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
              <DialogFooter><Button disabled={!reason.trim() || run.isPending} onClick={() => run.mutate({ method: "post", path: `${base}/c2/reopen`, body: { reason } })}>{t("common.confirm")}</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        )}
        <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
      </SheetContent>
    </Sheet>
  );
}

export function WfProductsView() {
  const { t, locale } = useI18n();
  const { can } = useSession();
  const list = useWfProducts();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const row = (p: WfProductRow) => (
    <TableRow key={p.id} data-testid="wf-product-row">
      <TableCell><button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(p.id)}>{p.code}</button><div className="text-xs text-muted-foreground">{p.name}</div></TableCell>
      <TableCell>{t(`wf.stages.${p.stage}`)}</TableCell>
      <TableCell><StatusBadge status={C2_TONE[p.c2Status]}>{t(`wf.c2Statuses.${p.c2Status}`)} {p.c2Ok}/13</StatusBadge></TableCell>
      <TableCell className="tabular-nums">{p.openQuestions || "—"}</TableCell>
      <TableCell className="tabular-nums">{p.done}/{p.tasks}</TableCell>
      <TableCell className={p.blocked ? "tabular-nums text-destructive" : "tabular-nums"}>{p.blocked || "—"}</TableCell>
      <TableCell className={p.overdue ? "tabular-nums font-medium text-destructive" : "tabular-nums"}>{p.overdue || "—"}</TableCell>
      <TableCell>{p.ownerName ?? "—"}</TableCell>
      <TableCell>{p.targetLaunch ? formatDate(p.targetLaunch, locale) : "—"}</TableCell>
    </TableRow>
  );
  return (
    <div>
      <PageHeader title={t("wf.productsTitle")} description={t("wf.productsSubtitle")}
        actions={can("workflow:manage") && <Button onClick={() => setCreating(true)} data-testid="new-wf-product"><Plus className="size-4" />{t("wf.newProduct")}</Button>} />
      <Card className="gap-0 py-0">
        {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : list.data.length === 0 ? <EmptyState title={t("wf.noProducts")} /> : (
          <Table>
            <TableHeader><TableRow>{([["wf.product"], ["wf.stage"], ["wf.c2"], ["wf.openQuestions"], ["wf.progress"], ["wf.blocked"], ["wf.overdueOnly"], ["wf.owner"], ["wf.launch"]] as const).map(([k]) => <TableHead key={k}>{t(k)}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{list.data.map(row)}</TableBody>
          </Table>
        )}
      </Card>
      <ProductSheet key={open} id={open} onClose={() => setOpen(null)} />
      {creating && <ProductDialog onClose={() => setCreating(false)} onSaved={(id) => { setCreating(false); setOpen(id); }} />}
    </div>
  );
}
