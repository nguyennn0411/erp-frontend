"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Page, PurchaseOrderDetail, PurchaseRequestDetail, PurchaseRequestRow, RequestStatus } from "@/types/api";

import { IdSelect, StatusBadge, useDepartments } from "../hr/shared";
import { formatCost, LinesEditor, linesValid, newLine, useWarehouses, type LineDraft } from "../inventory/shared";
import { useSupplierOptions } from "./suppliers-view";

const STATUSES: RequestStatus[] = ["DRAFT", "SUBMITTED", "APPROVED", "REJECTED", "ORDERED", "CANCELLED"];

function RequestDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; onSaved: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const warehouses = useWarehouses();
  const departments = useDepartments();
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [neededBy, setNeededBy] = useState("");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const save = useMutation({
    mutationFn: () => api.post<PurchaseRequestDetail>("/api/v1/purchase-requests", { warehouseId, departmentId, neededBy: neededBy || null, reason: reason || null,
      lines: lines.map((l) => ({ variantId: l.variant!.id, quantity: Number(l.quantity), estimatedUnitPrice: l.price === "" ? null : Number(l.price) })) }),
    onSuccess: (d) => {
      toast.success(t("common.created")); void qc.invalidateQueries({ queryKey: key("purchase-requests") }); onOpenChange(false);
      setLines([newLine()]); setReason(""); onSaved(d.request.id);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("requests.add")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-3">
            <IdSelect id="pr-wh" label={t("requests.warehouse")} value={warehouseId} onChange={setWarehouseId} noneLabel="—"
              options={(warehouses.data ?? []).filter((w) => w.status === "ACTIVE").map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} />
            <IdSelect id="pr-dept" label={t("requests.department")} value={departmentId} onChange={setDepartmentId} noneLabel={t("catalog.none")}
              options={(departments.data ?? []).map((d) => ({ id: d.id, label: d.name }))} />
            <TextField id="pr-needed" type="date" label={t("requests.neededBy")} value={neededBy} onChange={(e) => setNeededBy(e.target.value)} />
          </div>
          <TextField id="pr-reason" label={t("requests.reason")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <LinesEditor lines={lines} onChange={setLines} quantityLabel={t("documents.units")} priceLabel={t("requests.estimate")} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!warehouseId || !linesValid(lines) || save.isPending} onClick={() => save.mutate()} data-testid="save-request">{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestSheet({ requestId, onClose }: { requestId: string | null; onClose: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const suppliers = useSupplierOptions();
  const detail = useQuery({ queryKey: key("purchase-requests", requestId), queryFn: () => api.get<PurchaseRequestDetail>(`/api/v1/purchase-requests/${requestId}`), enabled: !!requestId });
  const d = detail.data;
  const [note, setNote] = useState("");
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const done = (x: PurchaseRequestDetail) => { qc.setQueryData(key("purchase-requests", requestId), x); void qc.invalidateQueries({ queryKey: key("purchase-requests") }); setNote(""); };
  const onError = (e: unknown) => toast.error(errorMessage(e, tDynamic));
  const act = useMutation({ mutationFn: (path: string) => api.post<PurchaseRequestDetail>(`/api/v1/purchase-requests/${requestId}/${path}`, path === "approve" || path === "reject" ? { note: note || null } : undefined), onSuccess: done, onError });
  const order = useMutation({
    mutationFn: () => api.post<PurchaseOrderDetail>(`/api/v1/purchase-requests/${requestId}/order`, { supplierId }),
    onSuccess: (po) => { void qc.invalidateQueries({ queryKey: key("purchase-requests") }); toast.success(po.order.number); router.push(`/procurement/orders?open=${po.order.id}`); },
    onError,
  });
  const est = d?.lines.reduce((s, l) => s + (l.estimatedUnitPrice ?? 0) * l.quantity, 0) ?? 0;
  return (
    <Sheet open={!!requestId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{d ? d.request.number : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{d.request.requesterName} · {d.request.warehouseCode} · {formatDateTime(d.request.createdAt, locale)}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <StatusBadge status={d.request.status}>{t(`requests.statuses.${d.request.status}`)}</StatusBadge>
                {d.departmentName && <span>{t("requests.department")}: {d.departmentName}</span>}
                {d.request.neededBy && <span>{t("requests.neededBy")}: {formatDate(d.request.neededBy, locale)}</span>}
                {d.purchaseOrderNumber && <button type="button" className="font-mono text-xs underline" onClick={() => router.push(`/procurement/orders?open=${d.request.purchaseOrderId}`)}>{t("requests.po")} {d.purchaseOrderNumber}</button>}
              </div>
              {d.request.reason && <p className="text-sm">{d.request.reason}</p>}
              <Table>
                <TableHeader><TableRow><TableHead>{t("stock.item")}</TableHead><TableHead>{t("documents.units")}</TableHead>
                  <TableHead>{t("requests.estimate")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.lines.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.variantLabel}</TableCell>
                      <TableCell className="tabular-nums">{formatNumber(l.quantity, locale)} {l.unit}</TableCell>
                      <TableCell className="tabular-nums">{l.estimatedUnitPrice != null ? formatNumber(l.estimatedUnitPrice, locale) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {est > 0 && <p className="text-right text-sm text-muted-foreground">≈ {formatNumber(est, locale)}</p>}
              {d.decidedByName && <p className="text-sm text-muted-foreground">{t("requests.decidedBy")}: {d.decidedByName} · {formatDateTime(d.decidedAt, locale)}{d.decisionNote && ` — ${d.decisionNote}`}</p>}

              <div className="flex flex-wrap gap-2">
                {d.canEdit && <Button onClick={() => act.mutate("submit")} disabled={act.isPending} data-testid="submit-request">{t("requests.submit")}</Button>}
                {(d.request.status === "DRAFT" || d.request.status === "SUBMITTED" || d.request.status === "APPROVED") && d.canEdit !== undefined && !d.canDecide
                  && <Button variant="ghost" className="text-destructive" onClick={() => act.mutate("cancel")} disabled={act.isPending}>{t("requests.cancel")}</Button>}
              </div>
              {d.canDecide && (
                <div className="space-y-2 rounded-md border p-3">
                  <TextField id="pr-note" label={t("requests.decisionNote")} value={note} onChange={(e) => setNote(e.target.value)} />
                  <div className="flex gap-2">
                    <Button onClick={() => act.mutate("approve")} disabled={act.isPending} data-testid="approve-request">{t("requests.approve")}</Button>
                    <Button variant="destructive" onClick={() => act.mutate("reject")} disabled={act.isPending || !note.trim()}>{t("requests.reject")}</Button>
                  </div>
                </div>
              )}
              {d.canOrder && (
                <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
                  <div className="min-w-60 flex-1">
                    <IdSelect id="pr-supplier" label={t("requests.orderSupplier")} value={supplierId} onChange={setSupplierId} noneLabel="—"
                      options={(suppliers.data?.items ?? []).map((s) => ({ id: s.id, label: `${s.code} · ${s.name} (${s.currency})` }))} />
                  </div>
                  <Button disabled={!supplierId || order.isPending} onClick={() => order.mutate()} data-testid="order-request">{t("requests.order")}</Button>
                </div>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<PurchaseRequestRow>();

export function RequestsView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [mine, setMine] = useState(!can("purchase_request:read"));
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "createdAt", dir: "desc" });
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: key("purchase-requests", { query, status, mine, page, sort }),
    queryFn: () => api.get<Page<PurchaseRequestRow>>("/api/v1/purchase-requests", { query: { q: query, status: status === "ALL" ? undefined : status, mine, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("number", { header: t("requests.number"), cell: (c) => <button type="button" className="font-mono text-xs hover:underline" onClick={() => setOpen(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("requesterName", { header: t("requests.requester"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("warehouseCode", { header: t("requests.warehouse"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    helper.accessor("units", { header: t("documents.units"), cell: (c) => `${formatNumber(c.getValue(), locale)} (${c.row.original.lineCount})` }),
    helper.accessor("neededBy", { header: t("requests.neededBy"), cell: (c) => (c.getValue() ? formatDate(c.getValue(), locale) : "—") }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`requests.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("createdAt", { header: t("common.createdAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("requests.title")} description={t("requests.subtitle")}
        actions={can("purchase_request:create") && <Button data-testid="create-request" onClick={() => setCreating(true)}><Plus className="size-4" />{t("requests.add")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`requests.statuses.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          {can("purchase_request:read") && (
            <div className="flex items-center gap-2">
              <Switch id="pr-mine" checked={mine} onCheckedChange={(v) => { setMine(v); setPage(0); }} />
              <Label htmlFor="pr-mine">{t("requests.mine")}</Label>
            </div>
          )}
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("requests.empty")} sortable={["number", "createdAt"]} sort={sort} onSortChange={setSort} rowTestId="request-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <RequestDialog open={creating} onOpenChange={setCreating} onSaved={setOpen} />
      <RequestSheet requestId={open} onClose={() => setOpen(null)} />
    </div>
  );
}

export { formatCost };
