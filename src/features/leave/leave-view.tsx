"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { LeaveBalance, LeaveRequest, LeaveType, Page } from "@/types/api";

import { IdSelect, StatusBadge, useEmployeeOptions } from "../hr/shared";

function useLeaveTypes() {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("leave", "types"), queryFn: () => api.get<LeaveType[]>("/api/v1/leave/types") });
}

export function RequestLeaveDialog({ open, onOpenChange, onBehalf }: { open: boolean; onOpenChange: (o: boolean) => void; onBehalf?: boolean }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const types = useLeaveTypes();
  const employees = useEmployeeOptions("leave:create");
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: () => api.post<LeaveRequest>("/api/v1/leave/requests", {
      employeeId: onBehalf ? employeeId : null, leaveTypeId: typeId, startDate: start, endDate: halfDay ? start : end, halfDay, reason,
    }),
    onSuccess: () => {
      toast.success(t("common.created"));
      void qc.invalidateQueries({ queryKey: key("leave") });
      void qc.invalidateQueries({ queryKey: key("me", "leave") });
      setStart(""); setEnd(""); setReason(""); setHalfDay(false);
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const valid = typeId && start && (halfDay || (end && end >= start)) && (!onBehalf || employeeId);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("leave.request")}{onBehalf ? ` — ${t("leave.onBehalf")}` : ""}</DialogTitle></DialogHeader>
        <FieldGroup>
          {onBehalf && (
            <IdSelect id="l-emp" label={t("attendance.employee")} value={employeeId} onChange={setEmployeeId}
              options={(employees.data?.items ?? []).map((e) => ({ id: e.id, label: `${e.code} · ${e.fullName}` }))} />
          )}
          <IdSelect id="l-type" label={t("leave.type")} value={typeId} onChange={setTypeId}
            options={(types.data ?? []).filter((x) => x.status === "ACTIVE").map((x) => ({ id: x.id, label: `${x.name} (${x.paid ? t("leave.paid") : t("leave.unpaid")})` }))} />
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={halfDay} onCheckedChange={(v) => setHalfDay(!!v)} />{t("leave.halfDay")}</label>
          <div className="grid grid-cols-2 gap-3">
            <TextField id="l-start" type="date" label={t("leave.start")} value={start} onChange={(e) => setStart(e.target.value)} />
            {!halfDay && <TextField id="l-end" type="date" label={t("leave.end")} value={end} min={start} onChange={(e) => setEnd(e.target.value)} />}
          </div>
          <TextField id="l-reason" label={t("leave.reason")} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!valid || save.isPending} onClick={() => save.mutate()}>{t("common.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DecisionButtons({ r }: { r: LeaveRequest }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const refresh = () => { void qc.invalidateQueries({ queryKey: key("leave") }); void qc.invalidateQueries({ queryKey: key("me", "leave") }); };
  const act = async (path: string, body: unknown, success: string) => {
    try { await api.post(`/api/v1/leave/requests/${r.id}/${path}`, body); toast.success(success); refresh(); }
    catch (e) { toast.error(errorMessage(e, tDynamic)); }
  };
  return (
    <div className="flex gap-1">
      {r.canDecide && (
        <>
          <Button size="sm" variant="outline" onClick={() => act("approve", {}, t("leave.approvedToast"))}><Check className="size-4" />{t("leave.approve")}</Button>
          <Button size="sm" variant="outline" onClick={() => setRejecting(true)}><X className="size-4" />{t("leave.reject")}</Button>
        </>
      )}
      {r.canCancel && (
        <ConfirmDialog trigger={<Button size="sm" variant="ghost">{t("leave.cancelRequest")}</Button>} title={t("leave.cancelRequest")}
          description={t("leave.cancelConfirm")} onConfirm={() => act("cancel", {}, t("common.saved"))} />
      )}
      <Dialog open={rejecting} onOpenChange={setRejecting}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("leave.reject")}</DialogTitle></DialogHeader>
          <TextField id="rej-note" label={t("leave.rejectReason")} value={note} onChange={(e) => setNote(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejecting(false)}>{t("common.cancel")}</Button>
            <Button variant="destructive" disabled={!note.trim()} onClick={async () => { await act("reject", { note }, t("leave.rejectedToast")); setRejecting(false); }}>{t("leave.reject")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const helper = columnHelper<LeaveRequest>();

function useRequestColumns(showEmployee: boolean) {
  const { t, locale } = useI18n();
  return useMemo(() => helper.columns([
    ...(showEmployee ? [helper.accessor("employeeName", { header: t("attendance.employee"), cell: (c) => `${c.row.original.employeeCode ?? ""} · ${c.getValue() ?? ""}` })] : []),
    helper.accessor("leaveTypeName", { header: t("leave.type"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("startDate", { header: t("leave.start"), cell: (c) => formatDate(c.getValue(), locale) }),
    helper.accessor("endDate", { header: t("leave.end"), cell: (c) => formatDate(c.getValue(), locale) }),
    helper.accessor("days", { header: t("leave.days"), cell: (c) => formatNumber(Number(c.getValue()), locale) }),
    helper.accessor("reason", { header: t("leave.reason"), cell: (c) => <span className="line-clamp-2 max-w-60">{c.getValue() ?? "—"}</span> }),
    helper.accessor("status", {
      header: t("common.status"),
      cell: (c) => (
        <span title={c.row.original.decisionNote ?? ""}>
          <StatusBadge status={c.getValue()}>{t(`leave.statuses.${c.getValue()}`)}</StatusBadge>
          {c.row.original.decidedByName && <span className="ml-1 text-xs text-muted-foreground">{c.row.original.decidedByName}</span>}
        </span>
      ),
    }),
    helper.display({ id: "actions", header: t("common.actions"), cell: ({ row }) => <DecisionButtons r={row.original} /> }),
  ]), [t, locale, showEmployee]);
}

function RequestTable({ path, queryKey, showEmployee }: { path: string; queryKey: unknown[]; showEmployee: boolean }) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const [page, setPage] = useState(0);
  const columns = useRequestColumns(showEmployee);
  const list = useQuery({
    queryKey: key(...queryKey, page),
    queryFn: () => api.get<Page<LeaveRequest>>(path, { query: { page, size: 20 } }),
    placeholderData: keepPreviousData,
  });
  return (
    <Card className="gap-0 py-0">
      <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
        onRetry={() => list.refetch()} emptyText={t("leave.empty")} rowTestId="leave-row" />
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
    </Card>
  );
}

export function LeaveBalances({ employeeId }: { employeeId?: string }) {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const year = new Date().getFullYear();
  const balances = useQuery({
    queryKey: employeeId ? key("leave", "balances", employeeId, year) : key("me", "leave", "balances", year),
    queryFn: () => employeeId
      ? api.get<LeaveBalance[]>("/api/v1/leave/balances", { query: { employeeId, year } })
      : api.get<LeaveBalance[]>("/api/v1/me/leave/balances", { query: { year } }),
  });
  if (!balances.data) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-3" data-testid="leave-balances">
      {balances.data.map((b) => (
        <Card key={b.leaveTypeId}>
          <CardContent className="space-y-1">
            <p className="text-sm text-muted-foreground">{b.name}</p>
            <p className="text-2xl font-semibold">{b.remaining === null ? t("leave.unlimited") : formatNumber(Number(b.remaining), locale)}</p>
            <p className="text-xs text-muted-foreground">
              {t("leave.used")}: {formatNumber(Number(b.approved), locale)} · {t("leave.pending")}: {formatNumber(Number(b.pending), locale)}
              {b.annualQuota !== null && ` · ${t("leave.quota")}: ${formatNumber(Number(b.annualQuota), locale)}`}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** Self-service block (portal + leave page). */
export function MyLeave() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button onClick={() => setOpen(true)}><Plus className="size-4" />{t("leave.request")}</Button></div>
      <LeaveBalances />
      <RequestTable path="/api/v1/me/leave/requests" queryKey={["me", "leave", "requests"]} showEmployee={false} />
      <RequestLeaveDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function TypesTab() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const types = useLeaveTypes();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [quota, setQuota] = useState("");
  const [paid, setPaid] = useState(true);
  const add = useMutation({
    mutationFn: () => api.post("/api/v1/leave/types", { code, name, paid, annualQuota: quota ? Number(quota) : null }),
    onSuccess: () => { setCode(""); setName(""); setQuota(""); void qc.invalidateQueries({ queryKey: key("leave", "types") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder={t("common.code")} className="w-32" aria-label={t("common.code")} />
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("common.name")} className="flex-1" aria-label={t("common.name")} />
          <Input value={quota} onChange={(e) => setQuota(e.target.value)} placeholder={t("leave.annualQuota")} inputMode="decimal" className="w-36" aria-label={t("leave.annualQuota")} />
          <label className="flex items-center gap-1.5 text-sm"><Checkbox checked={paid} onCheckedChange={(v) => setPaid(!!v)} />{t("leave.paid")}</label>
          <Button disabled={!code.trim() || !name.trim() || add.isPending} onClick={() => add.mutate()}><Plus className="size-4" />{t("leave.addType")}</Button>
        </div>
        <ul className="divide-y text-sm">
          {(types.data ?? []).map((x) => (
            <li key={x.id} className="flex items-center justify-between py-2">
              <span><span className="font-mono text-xs">{x.code}</span> · {x.name} · {x.paid ? t("leave.paid") : t("leave.unpaid")} · {x.annualQuota ?? t("leave.unlimited")}</span>
              <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
                title={t("common.delete")} description={x.name} onConfirm={async () => {
                  try { await api.delete(`/api/v1/leave/types/${x.id}`); await qc.invalidateQueries({ queryKey: key("leave", "types") }); }
                  catch (e) { toast.error(errorMessage(e, tDynamic)); }
                }} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function LeaveView() {
  const { t } = useI18n();
  const { can, canAnyScope } = useSession();
  const [onBehalfOpen, setOnBehalfOpen] = useState(false);
  const approver = canAnyScope("leave:approve");
  return (
    <div>
      <PageHeader title={t("leave.title")} description={t("leave.subtitle")}
        actions={canAnyScope("leave:create") && <Button variant="outline" onClick={() => setOnBehalfOpen(true)}><Plus className="size-4" />{t("leave.onBehalf")}</Button>} />
      <Tabs defaultValue={approver ? "approvals" : "all"}>
        <TabsList>
          {approver && <TabsTrigger value="approvals">{t("leave.approvals")}</TabsTrigger>}
          {canAnyScope("leave:read") && <TabsTrigger value="all">{t("leave.all")}</TabsTrigger>}
          {can("leave:manage") && <TabsTrigger value="types">{t("leave.types")}</TabsTrigger>}
        </TabsList>
        {approver && <TabsContent value="approvals"><RequestTable path="/api/v1/leave/approvals" queryKey={["leave", "approvals"]} showEmployee /></TabsContent>}
        {canAnyScope("leave:read") && <TabsContent value="all"><RequestTable path="/api/v1/leave/requests" queryKey={["leave", "all"]} showEmployee /></TabsContent>}
        {can("leave:manage") && <TabsContent value="types"><TypesTab /></TabsContent>}
      </Tabs>
      <RequestLeaveDialog open={onBehalfOpen} onOpenChange={setOnBehalfOpen} onBehalf />
    </div>
  );
}
