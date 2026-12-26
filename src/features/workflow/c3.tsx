"use client";

import { useState } from "react";

import { TextField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { WfC3Item, WfC3Status, WfLaunch, WfProductDetail } from "@/types/api";

import { EnumSelect, StatusBadge } from "../hr/shared";
import { useWfRun } from "./shared";

const TONE: Record<WfC3Status, string> = { PASS: "APPROVED", FAIL: "REJECTED", PENDING: "DRAFT", NA: "INACTIVE" };
const FORMS = ["F04", "F06", "F07", "F08", "F12", "F13", "F14", "F16", "F17", "F18", "F19", "F20", "F21", "F23", "F26", "F27"] as const;
/** The form that usually proves an item (from the F27 sample rows). */
const USUAL: Record<WfC3Item["code"], (typeof FORMS)[number]> = { M1: "F04", M2: "F06", M3: "F07", I1: "F12", I2: "F13", I3: "F12", I4: "F12", W1: "F16", W2: "F16", W3: "F17", W4: "F17",
  W5: "F17", W6: "F18", A1: "F19", A2: "F19", A3: "F20", A4: "F23", X1: "F18", X2: "F27" };
const SECTIONS = ["M", "I", "W", "A", "X"] as const;

function ItemDialog({ productId, item, onClose }: { productId: string; item: WfC3Item; onClose: () => void }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<WfC3Status>(item.status === "PENDING" ? "PASS" : item.status);
  const [form, setForm] = useState<(typeof FORMS)[number]>((item.evidenceForm as (typeof FORMS)[number] | null) ?? USUAL[item.code]);
  const [evidence, setEvidence] = useState(item.evidence ?? "");
  const [note, setNote] = useState(item.note ?? "");
  const run = useWfRun(onClose);
  const noteNeeded = status === "FAIL" || status === "NA";
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{item.code} · {t(`wf.c3.items.${item.code}`)}</DialogTitle></DialogHeader>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-2">
            <EnumSelect id="c3-status" label={t("wf.result")} value={status} values={item.code === "W2" || item.code === "W4" ? ["PASS", "FAIL", "NA", "PENDING"] as const : ["PASS", "FAIL", "PENDING"] as const}
              labelOf={(v) => t(`wf.c3.statuses.${v}`)} onChange={setStatus} />
            <EnumSelect id="c3-form" label={t("wf.c3.form")} value={form} values={FORMS} labelOf={(v) => v} onChange={setForm} />
          </div>
          <TextField id="c3-evidence" label={t("wf.evidence")} value={evidence} onChange={(e) => setEvidence(e.target.value)} />
          <TextField id="c3-note" label={noteNeeded ? t("wf.c3.note") : `${t("wf.c3.note")} (${t("common.optional").toLowerCase()})`} value={note} onChange={(e) => setNote(e.target.value)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button data-testid="save-c3" disabled={run.isPending || (status === "PASS" && !evidence.trim()) || (noteNeeded && !note.trim())}
            onClick={() => run.mutate({ method: "put", path: `/products/${productId}/c3/${item.code}`, body: { status, evidenceForm: form, evidence: evidence || null, note: note || null } })}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LaunchDialog({ d, onClose }: { d: WfProductDetail; onClose: () => void }) {
  const { t } = useI18n();
  const c3 = d.c3;
  const [decision, setDecision] = useState<WfLaunch>(c3.adsApprovedAt ? "GO" : c3.webApprovedAt ? "GO_ORGANIC" : "HOLD");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState("");
  const run = useWfRun(onClose);
  // only what the approvals allow; waiting or not selling is always possible
  const options: WfLaunch[] = [...(c3.adsApprovedAt ? ["GO" as const] : []), ...(c3.webApprovedAt ? ["GO_ORGANIC" as const] : []), "HOLD", "NO_GO"];
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("wf.c3.decide")}</DialogTitle><DialogDescription>{d.product.code} · {d.product.name}</DialogDescription></DialogHeader>
        <FieldGroup>
          <EnumSelect id="ld-decision" label={t("wf.c3.decision")} value={decision} values={options} labelOf={(v) => t(`wf.c3.decisions.${v}`)} onChange={setDecision} />
          {decision === "HOLD" && <TextField id="ld-date" type="date" label={t("wf.c3.reviewDate")} value={date} onChange={(e) => setDate(e.target.value)} />}
          <TextField id="ld-reason" label={t("wf.reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={!reason.trim() || (decision === "HOLD" && !date) || run.isPending}
            onClick={() => run.mutate({ path: `/products/${d.product.id}/launch`, body: { decision, reason, reviewDate: decision === "HOLD" ? date : null } })}>{t("common.confirm")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The 19 Go-Live items by department, the two approvals and the launch decision. */
export function C3Section({ d }: { d: WfProductDetail }) {
  const { t, locale } = useI18n();
  const [item, setItem] = useState<WfC3Item | null>(null);
  const [deciding, setDeciding] = useState(false);
  const run = useWfRun();
  const c3 = d.c3;
  const base = `/products/${d.product.id}/c3`;
  const facts = [c3.preparedByName && t("wf.c3.prepared", { name: c3.preparedByName }), c3.webApprovedByName && t("wf.c3.webApproved", { name: c3.webApprovedByName }),
    c3.adsApprovedByName && t("wf.c3.adsApproved", { name: c3.adsApprovedByName })].filter(Boolean).join(" · ");
  return (
    <section data-testid="c3">
      <div className="mb-1 flex flex-wrap items-center gap-2"><h3 className="text-sm font-medium">{t("wf.c3.title")}</h3>
        <StatusBadge status={c3.decision === "GO" || c3.decision === "GO_ORGANIC" ? "APPROVED" : c3.decision === "NO_GO" ? "REJECTED" : "DRAFT"}>{d.product.c3Ok}/19 · {c3.decision ? t(`wf.c3.decisions.${c3.decision}`) : t("wf.c3.noDecision")}</StatusBadge></div>
      {d.product.c2Status !== "HANDOFF_COMPLETE" ? <p className="text-sm text-muted-foreground">{t("wf.c3.needC2")}</p> : (
        <>
          <p className="text-xs text-muted-foreground">{t("wf.c3.hint")}</p>
          {c3.decision && <p className="mt-1 text-sm">{t("wf.c3.decided", { name: c3.decidedByName ?? "—" })}: {c3.reason}{c3.reviewDate && ` · ${t("wf.c3.reviewDate")} ${formatDate(c3.reviewDate, locale)}`}</p>}
          {facts && <p className="mt-1 text-xs text-muted-foreground">{facts}</p>}
          {c3.criticalIssues.length > 0 && <p className="mt-1 text-sm text-destructive">{t("wf.c3.critical", { list: c3.criticalIssues.join(", ") })}</p>}
          {SECTIONS.map((s) => (
            <div key={s} className="mt-3">
              <h4 className="text-xs font-medium text-muted-foreground">{t(`wf.c3.sections.${s}`)}</h4>
              <ul className="divide-y">{c3.items.filter((i) => i.code.startsWith(s)).map((i) => (
                <li key={i.code} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm" data-testid={`c3-${i.code}`}>
                  <div className="min-w-0 flex-1 basis-60"><span className="font-mono text-xs text-muted-foreground">{i.code}</span> {t(`wf.c3.items.${i.code}`)}
                    {(i.evidence || i.note) && <p className="text-xs break-words text-muted-foreground">{[i.evidence && `${i.evidenceForm}: ${i.evidence}`, i.note, i.checkedByName].filter(Boolean).join(" · ")}</p>}</div>
                  <StatusBadge status={TONE[i.status]}>{t(`wf.c3.statuses.${i.status}`)}</StatusBadge>
                  {i.editable && <Button size="sm" variant="outline" onClick={() => setItem(i)}>{t("wf.c3.update")}</Button>}
                </li>
              ))}</ul>
            </div>
          ))}
          <div className="mt-3 flex flex-wrap gap-2">
            {c3.canSubmit && <Button disabled={run.isPending} onClick={() => run.mutate({ path: `${base}/submit` })}>{t("wf.c3.submit")}</Button>}
            {c3.canApproveWeb && <Button disabled={run.isPending} onClick={() => run.mutate({ path: `${base}/approve-web` })}>{t("wf.c3.approveWeb")}</Button>}
            {c3.canApproveAds && <Button disabled={run.isPending} onClick={() => run.mutate({ path: `${base}/approve-ads` })}>{t("wf.c3.approveAds")}</Button>}
            {c3.canDecide && <Button variant="outline" onClick={() => setDeciding(true)}>{t("wf.c3.decide")}</Button>}
          </div>
        </>
      )}
      {item && <ItemDialog productId={d.product.id} item={item} onClose={() => setItem(null)} />}
      {deciding && <LaunchDialog d={d} onClose={() => setDeciding(false)} />}
    </section>
  );
}
