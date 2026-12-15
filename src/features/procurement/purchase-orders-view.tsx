"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import type { Page, PoStatus, PurchaseOrderDetail, PurchaseOrderRow, SupplierOffer } from "@/types/api";

import { EnumSelect, formatMoney, IdSelect, isoDate, StatusBadge } from "../hr/shared";
import { formatCost, LinesEditor, linesValid, newLine, requestId, useWarehouses, type LineDraft } from "../inventory/shared";
import { useSupplierOptions } from "./suppliers-view";

const STATUSES: PoStatus[] = ["DRAFT", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "COMPLETED", "CANCELLED"];
const METHODS = ["BANK_TRANSFER", "CASH", "CARD", "OTHER"] as const;
const TONE: Record<string, string> = { ORDERED: "SUBMITTED", PARTIALLY_RECEIVED: "IN_PROGRESS", RECEIVED: "APPROVED", UNPAID: "PENDING", PARTIAL: "IN_PROGRESS" };

/** Create (or edit a draft) purchase order. Picking a variant suggests the supplier's list price. */
function OrderDialog({ order, open, onOpenChange, onSaved }: {
  order: PurchaseOrderDetail | null; open: boolean; onOpenChange: (o: boolean) => void; onSaved: (id: string) => void;
}) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const suppliers = useSupplierOptions();
  const warehouses = useWarehouses();
  const [shown, setShown] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [expected, setExpected] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const marker = open ? (order?.order.id ?? "new") + (order?.version ?? "") : null;
  if (marker !== shown) {
    setShown(marker);
    setSupplierId(order?.order.supplierId ?? null); setWarehouseId(order?.order.warehouseId ?? null);
    setExpected(order?.order.expectedDate ?? ""); setNotes(order?.notes ?? "");
    setLines(order ? order.lines.map((l) => ({ ...newLine(), variant: { id: l.variantId, productId: "", productName: l.variantLabel ?? "", sku: l.sku, title: "Default",
      unit: l.unit ?? "", label: l.variantLabel ?? "" }, quantity: String(l.quantity), price: String(l.unitPrice) })) : [newLine()]);
  }
  const supplier = suppliers.data?.items.find((s) => s.id === supplierId);
  // suggest the supplier's list price when a variant is picked without a price
  const onLines = async (next: LineDraft[]) => {
    // a suggested price may have arrived after `next` was computed from the last render: do not lose it
    setLines((cur) => next.map((l) => {
      const now = cur.find((x) => x.key === l.key);
      const rendered = lines.find((x) => x.key === l.key);
      return now && rendered && l.price === rendered.price && now.price !== rendered.price && now.variant?.id === l.variant?.id ? { ...l, price: now.price } : l;
    }));
    if (!supplierId) return;
    for (const l of next) {
      const before = lines.find((x) => x.key === l.key);
      if (l.variant && l.price === "" && before?.variant?.id !== l.variant.id) {
        const offers = await api.get<SupplierOffer[]>("/api/v1/supplier-offers", { query: { variantId: l.variant.id } }).catch(() => []);
        const offer = offers.find((o) => o.supplierId === supplierId && o.currency === supplier?.currency);
        if (offer) setLines((cur) => cur.map((x) => (x.key === l.key && x.price === "" ? { ...x, price: String(offer.unitPrice) } : x)));
      }
    }
  };
  const save = useMutation({
    mutationFn: () => {
      const body = { supplierId, warehouseId, currency: supplier?.currency ?? order?.order.currency, expectedDate: expected || null, notes: notes || null,
        lines: lines.map((l) => ({ variantId: l.variant!.id, quantity: Number(l.quantity), unitPrice: Number(l.price || 0) })) };
      return order ? api.put<PurchaseOrderDetail>(`/api/v1/purchase-orders/${order.order.id}`, { ...body, version: order.version })
        : api.post<PurchaseOrderDetail>("/api/v1/purchase-orders", body);
    },
    onSuccess: (d) => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("purchase-orders") }); onOpenChange(false); onSaved(d.order.id); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{order ? `${t("common.edit")} ${order.order.number}` : t("purchaseOrders.add")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-3">
            <IdSelect id="po-supplier" label={t("purchaseOrders.supplier")} value={supplierId} onChange={setSupplierId} noneLabel="—"
              options={(suppliers.data?.items ?? []).map((s) => ({ id: s.id, label: `${s.code} · ${s.name} (${s.currency})` }))} />
            <IdSelect id="po-wh" label={t("purchaseOrders.warehouse")} value={warehouseId} onChange={setWarehouseId} noneLabel="—" disabled={!!order?.requestId}
              options={(warehouses.data ?? []).filter((w) => w.status === "ACTIVE").map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} />
            <TextField id="po-expected" type="date" label={t("purchaseOrders.expected")} value={expected} onChange={(e) => setExpected(e.target.value)} />
          </div>
          <TextField id="po-notes" label={t("suppliers.notes")} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <LinesEditor lines={lines} onChange={(n) => { void onLines(n); }} quantityLabel={t("documents.units")}
            priceLabel={`${t("purchaseOrders.unitPrice")}${supplier ? ` (${supplier.currency})` : ""}`} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!supplierId || !warehouseId || !linesValid(lines) || save.isPending} onClick={() => save.mutate()} data-testid="save-po">{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function OrderSheet({ orderId, onClose, onEdit }: { orderId: string | null; onClose: () => void; onEdit: (d: PurchaseOrderDetail) => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const detail = useQuery({ queryKey: key("purchase-orders", orderId), queryFn: () => api.get<PurchaseOrderDetail>(`/api/v1/purchase-orders/${orderId}`), enabled: !!orderId });
  const d = detail.data;
  const [receive, setReceive] = useState<Record<string, string>>({});
  const [rate, setRate] = useState("");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(isoDate(new Date()));
  const [method, setMethod] = useState<(typeof METHODS)[number]>("BANK_TRANSFER");
  const [reference, setReference] = useState("");
  const [quality, setQuality] = useState("5");
  const [delivery, setDelivery] = useState("5");
  const done = (x: PurchaseOrderDetail) => {
    qc.setQueryData(key("purchase-orders", orderId), x);
    void qc.invalidateQueries({ queryKey: key("purchase-orders") }); void qc.invalidateQueries({ queryKey: key("inventory") });
  };
  const onError = (e: unknown) => toast.error(errorMessage(e, tDynamic));
  const place = useMutation({ mutationFn: () => api.post<PurchaseOrderDetail>(`/api/v1/purchase-orders/${orderId}/place`), onSuccess: done, onError });
  const cancel = useMutation({ mutationFn: () => api.post<PurchaseOrderDetail>(`/api/v1/purchase-orders/${orderId}/cancel`, {}), onSuccess: done, onError });
  const doReceive = useMutation({
    mutationFn: () => {
      const lines = Object.entries(receive).filter(([, v]) => v !== "" && Number(v) > 0).map(([lineId, v]) => ({ lineId, quantity: Number(v) }));
      return api.post<PurchaseOrderDetail>(`/api/v1/purchase-orders/${orderId}/receipts`, { requestId: requestId(), exchangeRate: rate === "" ? null : Number(rate),
        lines: lines.length ? lines : null });
    },
    onSuccess: (x) => { done(x); setReceive({}); toast.success(t("common.saved")); }, onError,
  });
  const pay = useMutation({
    mutationFn: () => api.post<PurchaseOrderDetail>(`/api/v1/purchase-orders/${orderId}/payments`, { amount: Number(amount), paidOn, method, reference: reference || null }),
    onSuccess: (x) => { done(x); setAmount(""); setReference(""); toast.success(t("common.saved")); }, onError,
  });
  const review = useMutation({
    mutationFn: () => api.post(`/api/v1/suppliers/${d!.order.supplierId}/reviews`, { purchaseOrderId: orderId, qualityRating: Number(quality), deliveryRating: Number(delivery) }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: key("purchase-orders", orderId) }); void qc.invalidateQueries({ queryKey: key("suppliers") }); },
    onError,
  });
  const foreign = d && d.order.currency !== d.baseCurrency;
  return (
    <Sheet open={!!orderId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{d ? `${d.order.number} · ${d.order.supplierName}` : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>
            {d.order.warehouseCode} · {d.order.currency}{d.requestNumber && ` · ${t("purchaseOrders.fromRequest", { number: d.requestNumber })}`}
            {d.order.expectedDate && ` · ${t("purchaseOrders.expected")}: ${formatDate(d.order.expectedDate, locale)}`}
          </SheetDescription>}
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={TONE[d.order.status] ?? d.order.status}>{t(`purchaseOrders.statuses.${d.order.status}`)}</StatusBadge>
                <StatusBadge status={TONE[d.order.paymentStatus] ?? d.order.paymentStatus}>{t(`purchaseOrders.paymentStatuses.${d.order.paymentStatus}`)}</StatusBadge>
                {d.canEdit && <Button size="sm" variant="outline" onClick={() => onEdit(d)}>{t("common.edit")}</Button>}
                {d.canEdit && (
                  <ConfirmDialog destructive={false} trigger={<Button size="sm" data-testid="place-po">{t("purchaseOrders.place")}</Button>} title={t("purchaseOrders.place")}
                    description={t("purchaseOrders.placeConfirm", { number: d.order.number })} onConfirm={() => place.mutate()} />
                )}
                {(d.order.status === "DRAFT" || d.order.status === "ORDERED") && can("purchase_order:update") && d.lines.every((l) => l.receivedQuantity === 0) && (
                  <ConfirmDialog trigger={<Button size="sm" variant="ghost" className="text-destructive">{t("purchaseOrders.cancel")}</Button>} title={t("purchaseOrders.cancel")}
                    description={d.order.number} onConfirm={() => cancel.mutate()} />
                )}
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>{t("stock.item")}</TableHead><TableHead>{t("purchaseOrders.ordered")}</TableHead><TableHead>{t("purchaseOrders.received")}</TableHead>
                  <TableHead>{t("purchaseOrders.unitPrice")}</TableHead><TableHead>{t("purchaseOrders.lineTotal")}</TableHead>
                  {d.canReceive && <TableHead>{t("purchaseOrders.receive")}</TableHead>}</TableRow></TableHeader>
                <TableBody>
                  {d.lines.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.variantLabel}</TableCell>
                      <TableCell className="tabular-nums">{l.quantity} {l.unit}</TableCell>
                      <TableCell className="tabular-nums">{l.receivedQuantity}</TableCell>
                      <TableCell className="tabular-nums">{formatCost(l.unitPrice, d.order.currency, locale)}</TableCell>
                      <TableCell className="tabular-nums">{formatMoney(l.lineTotal, d.order.currency, locale)}</TableCell>
                      {d.canReceive && <TableCell>{l.remaining > 0 && (
                        <Input className="h-8 w-20" inputMode="numeric" placeholder={String(l.remaining)} aria-label={`${t("purchaseOrders.receive")} ${l.variantLabel ?? ""}`}
                          value={receive[l.id] ?? ""} onChange={(e) => setReceive((r) => ({ ...r, [l.id]: e.target.value.replace(/[^0-9]/g, "") }))} />
                      )}</TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="space-y-1 text-right text-sm">
                <p>{t("purchaseOrders.total")}: <b>{formatMoney(d.order.total, d.order.currency, locale)}</b></p>
                <p>{t("purchaseOrders.paid")}: {formatMoney(d.order.paidAmount, d.order.currency, locale)} · {t("purchaseOrders.outstanding")}: <b>{formatMoney(d.order.outstanding, d.order.currency, locale)}</b></p>
              </div>

              {d.canReceive && (
                <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
                  {foreign && (
                    <div className="w-56"><TextField id="po-rate" label={t("purchaseOrders.exchangeRate", { from: d.order.currency, to: d.baseCurrency })} hint={t("purchaseOrders.exchangeHint")}
                      inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))} /></div>
                  )}
                  <Button disabled={doReceive.isPending || (!!foreign && rate === "")} onClick={() => doReceive.mutate()} data-testid="receive-po">
                    {Object.values(receive).some((v) => v !== "") ? t("purchaseOrders.receive") : t("purchaseOrders.receiveAll")}
                  </Button>
                </div>
              )}

              {d.canPay && (
                <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
                  <div className="w-40"><TextField id="pay-amount" label={`${t("purchaseOrders.amount")} (${d.order.currency})`} inputMode="decimal" value={amount}
                    placeholder={String(d.order.outstanding)} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} /></div>
                  <div className="w-40"><TextField id="pay-date" type="date" label={t("purchaseOrders.paidOn")} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></div>
                  <div className="w-40"><EnumSelect id="pay-method" label={t("purchaseOrders.method")} value={method} values={METHODS} labelOf={(v) => t(`purchaseOrders.methods.${v}`)} onChange={setMethod} /></div>
                  <div className="w-40"><TextField id="pay-ref" label={t("purchaseOrders.reference")} value={reference} onChange={(e) => setReference(e.target.value)} /></div>
                  <Button disabled={amount === "" || Number(amount) <= 0 || pay.isPending} onClick={() => pay.mutate()} data-testid="pay-po">{t("purchaseOrders.pay")}</Button>
                </div>
              )}

              {d.receipts.length > 0 && (
                <div>
                  <p className="mb-1 text-sm font-medium">{t("purchaseOrders.receipts")}</p>
                  <ul className="divide-y text-sm">
                    {d.receipts.map((r) => (
                      <li key={r.id} className="flex justify-between py-1.5">
                        <span>{formatDateTime(r.receivedAt, locale)} · {r.receivedByName}</span>
                        {Number(r.exchangeRate) !== 1 && <span className="text-xs text-muted-foreground">× {r.exchangeRate}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {d.payments.length > 0 && (
                <div>
                  <p className="mb-1 text-sm font-medium">{t("purchaseOrders.payments")}</p>
                  <ul className="divide-y text-sm">
                    {d.payments.map((p) => (
                      <li key={p.id} className="flex justify-between py-1.5">
                        <span>{formatDate(p.paidOn, locale)} · {t(`purchaseOrders.methods.${p.method as (typeof METHODS)[number]}`)}{p.reference && ` · ${p.reference}`}</span>
                        <b className="tabular-nums">{formatMoney(p.amount, d.order.currency, locale)}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!d.reviewed && can("supplier:create") && ["PARTIALLY_RECEIVED", "RECEIVED", "COMPLETED"].includes(d.order.status) && (
                <div className="flex flex-wrap items-end gap-2 rounded-md border p-3">
                  <div className="w-32"><EnumSelect id="po-rq" label={t("suppliers.quality")} value={quality} values={["5", "4", "3", "2", "1"] as const} labelOf={(v) => `${v} ★`} onChange={setQuality} /></div>
                  <div className="w-32"><EnumSelect id="po-rd" label={t("suppliers.delivery")} value={delivery} values={["5", "4", "3", "2", "1"] as const} labelOf={(v) => `${v} ★`} onChange={setDelivery} /></div>
                  <Button variant="outline" disabled={review.isPending} onClick={() => review.mutate()}>{t("purchaseOrders.review")}</Button>
                </div>
              )}
              {d.reviewed && <Badge variant="outline">★ {t("suppliers.reviews")}</Badge>}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<PurchaseOrderRow>();

export function PurchaseOrdersView() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const params = useSearchParams();
  const suppliers = useSupplierOptions(false);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [supplierId, setSupplierId] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "createdAt", dir: "desc" });
  const [open, setOpen] = useState<string | null>(params.get("open"));
  const [editing, setEditing] = useState<PurchaseOrderDetail | null>(null);
  const [dialog, setDialog] = useState(false);
  const query = useDebounce(q, 300);
  const filters = { q: query, status: status === "ALL" ? undefined : status, supplierId: supplierId === "ALL" ? undefined : supplierId };
  const list = useQuery({
    queryKey: key("purchase-orders", { filters, page, sort }),
    queryFn: () => api.get<Page<PurchaseOrderRow>>("/api/v1/purchase-orders", { query: { ...filters, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("number", { header: t("purchaseOrders.number"), cell: (c) => <button type="button" className="font-mono text-xs hover:underline" onClick={() => setOpen(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("supplierName", { header: t("purchaseOrders.supplier"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("warehouseCode", { header: t("purchaseOrders.warehouse"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    helper.accessor("total", { header: t("purchaseOrders.total"), cell: (c) => <span className="tabular-nums">{formatMoney(c.getValue(), c.row.original.currency, locale)}</span> }),
    helper.accessor("outstanding", { header: t("purchaseOrders.outstanding"), cell: (c) => <span className="tabular-nums">{formatMoney(c.getValue(), c.row.original.currency, locale)}</span> }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={TONE[c.getValue()] ?? c.getValue()}>{t(`purchaseOrders.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("paymentStatus", { header: t("purchaseOrders.payments"), cell: (c) => <StatusBadge status={TONE[c.getValue()] ?? c.getValue()}>{t(`purchaseOrders.paymentStatuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("createdAt", { header: t("common.createdAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("purchaseOrders.title")} description={t("purchaseOrders.subtitle")} actions={
        <div className="flex gap-2">
          {can("purchase_order:export") && (
            <Button variant="outline" onClick={() => api.download("/api/v1/purchase-orders/export", { supplierId: filters.supplierId, status: filters.status },
              `purchase-orders-${new Date().toISOString().slice(0, 10)}.csv`).catch((e) => toast.error(errorMessage(e, tDynamic)))}><Download className="size-4" />{t("common.export")}</Button>
          )}
          {can("purchase_order:create") && <Button data-testid="create-po" onClick={() => { setEditing(null); setDialog(true); }}><Plus className="size-4" />{t("purchaseOrders.add")}</Button>}
        </div>
      } />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`purchaseOrders.statuses.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={supplierId} onValueChange={(v) => { setSupplierId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-56" aria-label={t("purchaseOrders.supplier")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("purchaseOrders.allSuppliers")}</SelectItem>
              {(suppliers.data?.items ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("purchaseOrders.empty")} sortable={["number", "createdAt"]} sort={sort} onSortChange={setSort} rowTestId="po-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <OrderSheet orderId={open} onClose={() => setOpen(null)} onEdit={(d) => { setEditing(d); setDialog(true); }} />
      <OrderDialog order={editing} open={dialog} onOpenChange={setDialog} onSaved={setOpen} />
    </div>
  );
}
