"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calculator, Check, Download, Pencil, Plus, Send, Trash2, Undo2, Wallet } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination } from "@/components/common/data-table";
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
import { formatDate, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { CompensationRow, Page, PayrollLine, PayrollPolicy, PayrollRun, PayrollRunDetail, Payslip, TaxBracket } from "@/types/api";

import { EnumSelect, formatMoney, StatusBadge } from "../hr/shared";

function useCurrency() {
  const { company } = useSession();
  const key = useCompanyKey();
  const profile = useQuery({
    queryKey: key("company", "current"),
    queryFn: () => api.get<{ baseCurrency: string }>("/api/v1/companies/current"),
    enabled: !!company,
  });
  return profile.data?.baseCurrency ?? "VND";
}

function CreateRunDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const [name, setName] = useState(`Lương tháng ${now.getMonth() + 1}/${now.getFullYear()}`);
  const [start, setStart] = useState(iso(first));
  const [end, setEnd] = useState(iso(last));
  const [source, setSource] = useState<"FULL" | "ATTENDANCE">("FULL");
  const save = useMutation({
    mutationFn: () => api.post<PayrollRunDetail>("/api/v1/payroll/runs", { name, periodStart: start, periodEnd: end, paidDaysSource: source }),
    onSuccess: (d) => {
      void qc.invalidateQueries({ queryKey: key("payroll") });
      onOpenChange(false);
      router.push(`/hr/payroll/${d.run.id}`);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("payroll.newRun")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <TextField id="r-name" label={t("payroll.name")} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <TextField id="r-start" type="date" label={t("payroll.periodStart")} value={start} onChange={(e) => setStart(e.target.value)} />
            <TextField id="r-end" type="date" label={t("payroll.periodEnd")} value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <EnumSelect id="r-src" label={t("payroll.paidDaysSource")} value={source} values={["FULL", "ATTENDANCE"] as const}
            labelOf={(v) => t(`payroll.sources.${v}`)} onChange={setSource} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!name.trim() || !start || !end || save.isPending} onClick={() => save.mutate()}>{t("common.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const runHelper = columnHelper<PayrollRun>();

function RunsTab() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: key("payroll", "runs", page),
    queryFn: () => api.get<Page<PayrollRun>>("/api/v1/payroll/runs", { query: { page, size: 20 } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => runHelper.columns([
    runHelper.accessor("name", { header: t("payroll.name"), cell: (c) => <Link className="font-medium hover:underline" href={`/hr/payroll/${c.row.original.id}`}>{c.getValue()}</Link> }),
    runHelper.accessor("periodStart", { header: t("payroll.period"), cell: (c) => `${formatDate(c.getValue(), locale)} – ${formatDate(c.row.original.periodEnd, locale)}` }),
    runHelper.accessor("employeeCount", { header: t("payroll.employees") }),
    runHelper.accessor("totalNet", { header: t("payroll.net"), cell: (c) => formatMoney(c.getValue(), c.row.original.currency, locale) }),
    runHelper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`payroll.statuses.${c.getValue()}`)}</StatusBadge> }),
  ]), [t, locale]);
  return (
    <Card className="gap-0 py-0">
      {can("payroll:create") && <div className="flex justify-end border-b p-3"><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-4" />{t("payroll.newRun")}</Button></div>}
      <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
        onRetry={() => list.refetch()} emptyText={t("payroll.empty")} rowTestId="payroll-run-row" />
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      <CreateRunDialog open={open} onOpenChange={setOpen} />
    </Card>
  );
}

function CompensationDialog({ row, open, onOpenChange }: { row: CompensationRow | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const c = row?.compensation;
  const [shown, setShown] = useState<string | null>(null);
  const [base, setBase] = useState("");
  const [allowance, setAllowance] = useState("");
  const [nonTax, setNonTax] = useState("");
  const [insurance, setInsurance] = useState("");
  const [dependents, setDependents] = useState("0");
  const marker = open && row ? row.employeeId : null;
  if (marker !== shown) {
    setShown(marker);
    setBase(c ? String(c.baseSalary) : ""); setAllowance(c ? String(c.allowance) : "0"); setNonTax(c ? String(c.nonTaxableAllowance) : "0");
    setInsurance(c?.insuranceSalary != null ? String(c.insuranceSalary) : ""); setDependents(c ? String(c.dependents) : "0");
  }
  const money = (s: string) => /^\d+(\.\d{1,2})?$/.test(s);
  const valid = money(base) && money(allowance || "0") && money(nonTax || "0") && (!insurance || money(insurance)) && /^\d{1,2}$/.test(dependents);
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/payroll/compensations/${row!.employeeId}`, {
      baseSalary: base, allowance: allowance || "0", nonTaxableAllowance: nonTax || "0", insuranceSalary: insurance || null,
      dependents: Number(dependents), version: c?.version ?? null,
    }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("payroll", "compensations") }); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("payroll.setSalary")} — {row?.employeeCode} · {row?.employeeName}</DialogTitle></DialogHeader>
        <FieldGroup className="grid gap-3 sm:grid-cols-2">
          <TextField id="c-base" inputMode="decimal" label={t("payroll.baseSalary")} value={base} onChange={(e) => setBase(e.target.value)} />
          <TextField id="c-allow" inputMode="decimal" label={t("payroll.allowance")} value={allowance} onChange={(e) => setAllowance(e.target.value)} />
          <TextField id="c-nontax" inputMode="decimal" label={t("payroll.nonTaxableAllowance")} value={nonTax} onChange={(e) => setNonTax(e.target.value)} />
          <TextField id="c-ins" inputMode="decimal" label={t("payroll.insuranceSalary")} hint={t("payroll.baseSalary")} value={insurance} onChange={(e) => setInsurance(e.target.value)} />
          <TextField id="c-dep" inputMode="numeric" label={t("payroll.dependents")} value={dependents} onChange={(e) => setDependents(e.target.value)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CompensationsTab() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const currency = useCurrency();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<CompensationRow | null>(null);
  const list = useQuery({ queryKey: key("payroll", "compensations"), queryFn: () => api.get<CompensationRow[]>("/api/v1/payroll/compensations") });
  const rows = (list.data ?? []).filter((r) => !q.trim() || (r.employeeCode + r.employeeName).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Card className="gap-0 py-0">
      <div className="border-b p-3"><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("common.searchPlaceholder")} className="sm:max-w-xs" aria-label={t("common.search")} /></div>
      {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : rows.length === 0 ? <EmptyState title={t("employees.empty")} /> : (
        <Table>
          <TableHeader><TableRow>
            <TableHead>{t("attendance.employee")}</TableHead><TableHead>{t("payroll.baseSalary")}</TableHead><TableHead>{t("payroll.allowance")}</TableHead>
            <TableHead>{t("payroll.nonTaxableAllowance")}</TableHead><TableHead>{t("payroll.dependents")}</TableHead><TableHead />
          </TableRow></TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.employeeId} data-testid="compensation-row">
                <TableCell>{r.employeeCode} · {r.employeeName}</TableCell>
                <TableCell>{r.compensation ? formatMoney(r.compensation.baseSalary, currency, locale) : <span className="text-muted-foreground">{t("payroll.notSet")}</span>}</TableCell>
                <TableCell>{r.compensation ? formatMoney(r.compensation.allowance, currency, locale) : "—"}</TableCell>
                <TableCell>{r.compensation ? formatMoney(r.compensation.nonTaxableAllowance, currency, locale) : "—"}</TableCell>
                <TableCell>{r.compensation?.dependents ?? "—"}</TableCell>
                <TableCell>{can("payroll:update") && <Button variant="ghost" size="icon" aria-label={t("payroll.setSalary")} onClick={() => setEditing(r)}><Pencil className="size-4" /></Button>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <CompensationDialog row={editing} open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }} />
    </Card>
  );
}

function PolicyTab() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const policy = useQuery({ queryKey: key("payroll", "policy"), queryFn: () => api.get<PayrollPolicy>("/api/v1/payroll/policy") });
  if (policy.isPending) return <TableSkeleton />;
  if (policy.error) return <ErrorState error={policy.error} onRetry={() => policy.refetch()} />;
  return <PolicyForm key={policy.data.version} policy={policy.data} editable={can("payroll:manage")}
    onSaved={() => void qc.invalidateQueries({ queryKey: key("payroll", "policy") })} tDynamic={tDynamic} t={t} />;
}

function PolicyForm({ policy, editable, onSaved, t, tDynamic }: {
  policy: PayrollPolicy; editable: boolean; onSaved: () => void;
  t: ReturnType<typeof useI18n>["t"]; tDynamic: ReturnType<typeof useI18n>["tDynamic"];
}) {
  const [rate, setRate] = useState(String(Number(policy.employeeInsuranceRate) * 100));
  const [cap, setCap] = useState(policy.insuranceSalaryCap != null ? String(policy.insuranceSalaryCap) : "");
  const [personal, setPersonal] = useState(String(policy.personalDeduction));
  const [dependent, setDependent] = useState(String(policy.dependentDeduction));
  const [brackets, setBrackets] = useState<{ upTo: string; rate: string }[]>(
    policy.taxBrackets.map((b: TaxBracket) => ({ upTo: b.upTo == null ? "" : String(b.upTo), rate: String(Number(b.rate) * 100) })));
  const save = useMutation({
    mutationFn: () => api.put("/api/v1/payroll/policy", {
      employeeInsuranceRate: Number(rate) / 100, insuranceSalaryCap: cap ? cap : null, personalDeduction: personal, dependentDeduction: dependent,
      taxBrackets: brackets.map((b) => ({ upTo: b.upTo ? b.upTo : null, rate: Number(b.rate) / 100 })), version: policy.version,
    }),
    onSuccess: () => { toast.success(t("common.saved")); onSaved(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Card>
      <CardContent className="space-y-4">
        <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">{t("payroll.policyHint")}</p>
        <div className="grid gap-3 sm:grid-cols-4">
          <TextField id="pp-rate" inputMode="decimal" label={`${t("payroll.insuranceRate")} (%)`} value={rate} disabled={!editable} onChange={(e) => setRate(e.target.value)} />
          <TextField id="pp-cap" inputMode="decimal" label={t("payroll.insuranceCap")} value={cap} disabled={!editable} onChange={(e) => setCap(e.target.value)} />
          <TextField id="pp-personal" inputMode="decimal" label={t("payroll.personalDeduction")} value={personal} disabled={!editable} onChange={(e) => setPersonal(e.target.value)} />
          <TextField id="pp-dep" inputMode="decimal" label={t("payroll.dependentDeduction")} value={dependent} disabled={!editable} onChange={(e) => setDependent(e.target.value)} />
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">{t("payroll.brackets")}</p>
          <div className="space-y-2">
            {brackets.map((b, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input className="w-48" inputMode="decimal" value={b.upTo} placeholder={t("payroll.noLimit")} disabled={!editable} aria-label={t("payroll.upTo")}
                  onChange={(e) => setBrackets((s) => s.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)))} />
                <Input className="w-24" inputMode="decimal" value={b.rate} disabled={!editable} aria-label={t("payroll.rate")}
                  onChange={(e) => setBrackets((s) => s.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} />
                <span className="text-sm text-muted-foreground">%</span>
                {editable && <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => setBrackets((s) => s.filter((_, j) => j !== i))}><Trash2 className="size-4" /></Button>}
              </div>
            ))}
            {editable && <Button variant="outline" size="sm" onClick={() => setBrackets((s) => [...s, { upTo: "", rate: "" }])}><Plus className="size-4" />{t("payroll.addBracket")}</Button>}
          </div>
        </div>
        {editable && <Button onClick={() => save.mutate()} disabled={save.isPending}>{t("common.save")}</Button>}
      </CardContent>
    </Card>
  );
}

export function PayrollView() {
  const { t } = useI18n();
  return (
    <div>
      <PageHeader title={t("payroll.title")} description={t("payroll.subtitle")} />
      <Tabs defaultValue="runs">
        <TabsList>
          <TabsTrigger value="runs">{t("payroll.runs")}</TabsTrigger>
          <TabsTrigger value="compensations">{t("payroll.compensations")}</TabsTrigger>
          <TabsTrigger value="policy">{t("payroll.policy")}</TabsTrigger>
        </TabsList>
        <TabsContent value="runs"><RunsTab /></TabsContent>
        <TabsContent value="compensations"><CompensationsTab /></TabsContent>
        <TabsContent value="policy"><PolicyTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function LineDialog({ runId, line, open, onOpenChange }: { runId: string; line: PayrollLine | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [shown, setShown] = useState<string | null>(null);
  const [paidDays, setPaidDays] = useState("");
  const [bonus, setBonus] = useState("");
  const [deduction, setDeduction] = useState("");
  const [note, setNote] = useState("");
  const marker = open && line ? line.id : null;
  if (marker !== shown) {
    setShown(marker);
    setPaidDays(line ? String(line.paidDays) : ""); setBonus(line ? String(line.bonus) : ""); setDeduction(line ? String(line.otherDeduction) : "");
    setNote(line?.note ?? "");
  }
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/payroll/runs/${runId}/lines/${line!.id}`, { paidDays, bonus, otherDeduction: deduction, note, version: line!.version }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("payroll") }); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{line?.employeeCode} · {line?.employeeName}</DialogTitle></DialogHeader>
        <FieldGroup className="grid gap-3 sm:grid-cols-2">
          <TextField id="ln-days" inputMode="decimal" label={`${t("payroll.paidDays")} (≤ ${line?.standardDays ?? ""})`} value={paidDays} onChange={(e) => setPaidDays(e.target.value)} />
          <TextField id="ln-bonus" inputMode="decimal" label={t("payroll.bonus")} value={bonus} onChange={(e) => setBonus(e.target.value)} />
          <TextField id="ln-ded" inputMode="decimal" label={t("payroll.otherDeduction")} value={deduction} onChange={(e) => setDeduction(e.target.value)} />
          <TextField id="ln-note" label={t("attendance.note")} value={note} onChange={(e) => setNote(e.target.value)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PayrollRunView({ id }: { id: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const { can, user } = useSession();
  const [editing, setEditing] = useState<PayrollLine | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const detail = useQuery({ queryKey: key("payroll", "run", id), queryFn: () => api.get<PayrollRunDetail>(`/api/v1/payroll/runs/${id}`) });
  const action = useMutation({
    mutationFn: ({ path, body }: { path: string; body: Record<string, unknown> }) => api.post<PayrollRunDetail>(`/api/v1/payroll/runs/${id}/${path}`, body),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("payroll") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  if (detail.isPending) return <TableSkeleton />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={() => detail.refetch()} />;
  const { run, lines, missingCompensation } = detail.data;
  const money = (v: number) => formatMoney(v, run.currency, locale);
  const version = { version: run.version };
  const draft = run.status === "DRAFT";
  return (
    <div>
      <PageHeader title={run.name}
        description={`${formatDate(run.periodStart, locale)} – ${formatDate(run.periodEnd, locale)} · ${t("payroll.standardDays")}: ${formatNumber(Number(run.standardDays), locale)} · ${t(`payroll.sources.${run.paidDaysSource}`)}`}
        actions={<>
          <StatusBadge status={run.status}>{t(`payroll.statuses.${run.status}`)}</StatusBadge>
          {draft && can("payroll:update") && <Button variant="outline" onClick={() => action.mutate({ path: "recalculate", body: version })}><Calculator className="size-4" />{t("payroll.recalculate")}</Button>}
          {draft && can("payroll:update") && <Button onClick={() => action.mutate({ path: "submit", body: version })}><Send className="size-4" />{t("payroll.submit")}</Button>}
          {run.status === "SUBMITTED" && can("payroll:approve") && run.submittedBy !== user.id && (
            <>
              <Button onClick={() => action.mutate({ path: "approve", body: version })}><Check className="size-4" />{t("payroll.approve")}</Button>
              <Button variant="outline" onClick={() => setRejectOpen(true)}><Undo2 className="size-4" />{t("payroll.reject")}</Button>
            </>
          )}
          {run.status === "APPROVED" && can("payroll:approve") && <Button onClick={() => action.mutate({ path: "mark-paid", body: version })}><Wallet className="size-4" />{t("payroll.markPaid")}</Button>}
          {can("payroll:export") && <Button variant="outline" onClick={() => api.download(`/api/v1/payroll/runs/${id}/export`, undefined, `payroll-${run.periodStart}.csv`).catch((e) => toast.error(errorMessage(e, tDynamic)))}><Download className="size-4" />{t("common.export")}</Button>}
          {draft && can("payroll:delete") && (
            <ConfirmDialog trigger={<Button variant="outline"><Trash2 className="size-4 text-destructive" />{t("payroll.deleteRun")}</Button>}
              title={t("payroll.deleteRun")} description={t("payroll.deleteConfirm")}
              onConfirm={async () => { try { await api.delete(`/api/v1/payroll/runs/${id}`); await qc.invalidateQueries({ queryKey: key("payroll") }); router.push("/hr/payroll"); } catch (e) { toast.error(errorMessage(e, tDynamic)); } }} />
          )}
        </>} />
      {run.status === "SUBMITTED" && run.submittedBy === user.id && <p className="mb-3 text-sm text-muted-foreground">{t("payroll.sodHint")}</p>}
      {run.rejectionNote && <p className="mb-3 rounded-md border border-destructive/40 p-3 text-sm">{t("payroll.rejected", { note: run.rejectionNote })}</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        {[["payroll.gross", run.totalGross], ["payroll.insurance", run.totalInsurance], ["payroll.tax", run.totalTax], ["payroll.net", run.totalNet]].map(([label, v]) => (
          <Card key={label as string}><CardHeader><CardTitle className="text-sm text-muted-foreground">{t(label as "payroll.gross")}</CardTitle></CardHeader>
            <CardContent className="text-xl font-semibold">{money(v as number)}</CardContent></Card>
        ))}
      </div>
      {missingCompensation.length > 0 && (
        <p className="mb-3 text-sm text-muted-foreground">{t("payroll.missing")} {missingCompensation.map((m) => `${m.employeeCode} · ${m.employeeName}`).join(", ")}</p>
      )}
      <Card className="gap-0 overflow-x-auto py-0">
        {lines.length === 0 ? <EmptyState title={t("common.noData")} /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t("attendance.employee")}</TableHead><TableHead>{t("payroll.baseSalary")}</TableHead><TableHead>{t("payroll.paidDays")}</TableHead>
              <TableHead>{t("payroll.bonus")}</TableHead><TableHead>{t("payroll.gross")}</TableHead><TableHead>{t("payroll.insurance")}</TableHead>
              <TableHead>{t("payroll.tax")}</TableHead><TableHead>{t("payroll.otherDeduction")}</TableHead><TableHead>{t("payroll.net")}</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {lines.map((l) => (
                <TableRow key={l.id} data-testid="payroll-line">
                  <TableCell>{l.employeeCode} · {l.employeeName}</TableCell>
                  <TableCell>{money(l.baseSalary)}</TableCell>
                  <TableCell>{formatNumber(Number(l.paidDays), locale)}/{formatNumber(Number(l.standardDays), locale)}</TableCell>
                  <TableCell>{money(l.bonus)}</TableCell>
                  <TableCell>{money(l.gross)}</TableCell>
                  <TableCell>{money(l.insurance)}</TableCell>
                  <TableCell>{money(l.incomeTax)}</TableCell>
                  <TableCell>{money(l.otherDeduction)}</TableCell>
                  <TableCell className="font-semibold">{money(l.net)}</TableCell>
                  <TableCell>{draft && can("payroll:update") && <Button variant="ghost" size="icon" aria-label={t("common.edit")} onClick={() => setEditing(l)}><Pencil className="size-4" /></Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      <LineDialog runId={id} line={editing} open={!!editing} onOpenChange={(o) => { if (!o) setEditing(null); }} />
      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("payroll.reject")}</DialogTitle></DialogHeader>
          <TextField id="pr-note" label={t("payroll.rejectReason")} value={rejectNote} onChange={(e) => setRejectNote(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>{t("common.cancel")}</Button>
            <Button variant="destructive" disabled={!rejectNote.trim()} onClick={() => { action.mutate({ path: "reject", body: { ...version, note: rejectNote } }); setRejectOpen(false); }}>{t("payroll.reject")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Self-service payslips (approved / paid runs only). */
export function MyPayslips() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const slips = useQuery({ queryKey: key("me", "payslips"), queryFn: () => api.get<Payslip[]>("/api/v1/me/payslips") });
  if (slips.isPending) return <TableSkeleton />;
  if (slips.error) return <ErrorState error={slips.error} onRetry={() => slips.refetch()} />;
  if (slips.data.length === 0) return <EmptyState title={t("payroll.noPayslips")} />;
  return (
    <div className="space-y-3">
      {slips.data.map((s) => {
        const m = (v: number) => formatMoney(v, s.currency, locale);
        const l = s.line;
        return (
          <Card key={s.runId} data-testid="payslip">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>{s.runName}</CardTitle>
              <StatusBadge status={s.runStatus}>{t(`payroll.statuses.${s.runStatus}`)}</StatusBadge>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm sm:grid-cols-3">
              <span>{t("payroll.baseSalary")}: <b>{m(l.baseSalary)}</b></span>
              <span>{t("payroll.paidDays")}: <b>{formatNumber(Number(l.paidDays), locale)}/{formatNumber(Number(l.standardDays), locale)}</b></span>
              <span>{t("payroll.earnedBase")}: <b>{m(l.earnedBase)}</b></span>
              <span>{t("payroll.allowance")}: <b>{m(l.allowance)}</b></span>
              <span>{t("payroll.nonTaxableAllowance")}: <b>{m(l.nonTaxableAllowance)}</b></span>
              <span>{t("payroll.bonus")}: <b>{m(l.bonus)}</b></span>
              <span>{t("payroll.gross")}: <b>{m(l.gross)}</b></span>
              <span>{t("payroll.insurance")}: <b>{m(l.insurance)}</b></span>
              <span>{t("payroll.taxable")}: <b>{m(l.taxableIncome)}</b></span>
              <span>{t("payroll.tax")}: <b>{m(l.incomeTax)}</b></span>
              <span>{t("payroll.otherDeduction")}: <b>{m(l.otherDeduction)}</b></span>
              <span className="text-base">{t("payroll.net")}: <b>{m(l.net)}</b></span>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
