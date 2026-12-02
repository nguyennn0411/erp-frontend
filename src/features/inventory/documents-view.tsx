"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ClipboardList, Plus } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { DocumentType, Page, StockDocumentDetail, StockDocumentRow, VariantOption, Valuation } from "@/types/api";

import { EnumSelect, IdSelect, StatusBadge } from "../hr/shared";
import { formatCost, LinesEditor, linesValid, newLine, requestId, useWarehouses, VariantPicker, type LineDraft } from "./shared";
import { MovementsTable } from "./movements-view";

const POSTABLE = ["RECEIPT", "ISSUE", "TRANSFER", "ADJUSTMENT"] as const;
type Postable = (typeof POSTABLE)[number];

function NewDocumentDialog({ open, onOpenChange, onPosted }: { open: boolean; onOpenChange: (o: boolean) => void; onPosted: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const warehouses = useWarehouses();
  const operable = (warehouses.data ?? []).filter((w) => w.status === "ACTIVE" && w.canOperate);
  const [type, setType] = useState<Postable>("RECEIPT");
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const [rid, setRid] = useState(requestId());
  const reset = () => { setType("RECEIPT"); setWarehouseId(null); setTargetId(null); setReason(""); setLines([newLine()]); setRid(requestId()); };
  const signed = type === "ADJUSTMENT";
  const needsReason = type === "ISSUE" || type === "ADJUSTMENT";
  const withCost = type === "RECEIPT" || type === "ADJUSTMENT";
  const valid = !!warehouseId && linesValid(lines, { allowNegative: signed }) && (!needsReason || reason.trim().length > 0)
    && (type !== "TRANSFER" || (!!targetId && targetId !== warehouseId));
  const post = useMutation({
    mutationFn: () => api.post<StockDocumentDetail>("/api/v1/inventory/documents", {
      type, warehouseId, targetWarehouseId: type === "TRANSFER" ? targetId : null, reason: reason || null, requestId: rid,
      lines: lines.map((l) => ({ variantId: l.variant!.id, quantity: Number(l.quantity), unitCost: withCost && l.price !== "" ? Number(l.price) : null })),
    }),
    onSuccess: (d) => {
      toast.success(t("documents.posted", { number: d.document.number }));
      void qc.invalidateQueries({ queryKey: key("inventory") });
      onOpenChange(false); reset(); onPosted(d.document.id);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("documents.new")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-3">
            <EnumSelect id="doc-type" label={t("documents.type")} value={type} values={POSTABLE} labelOf={(v) => t(`documents.types.${v}`)} onChange={setType} />
            <IdSelect id="doc-wh" label={t("stock.warehouse")} value={warehouseId} onChange={setWarehouseId}
              options={operable.map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} noneLabel="—" />
            {type === "TRANSFER" && (
              <IdSelect id="doc-target" label={t("documents.target")} value={targetId} onChange={setTargetId}
                options={operable.filter((w) => w.id !== warehouseId).map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} noneLabel="—" />
            )}
          </div>
          <TextField id="doc-reason" label={needsReason ? t("documents.reason") : `${t("documents.reason")} (${t("common.optional")})`} value={reason}
            onChange={(e) => setReason(e.target.value)} />
          <LinesEditor lines={lines} onChange={setLines} quantityLabel={t("documents.units")} allowNegative={signed}
            priceLabel={withCost ? t("documents.unitCost") : undefined} priceHint={withCost ? t("documents.costHint") : undefined} />
          {signed && <p className="text-xs text-muted-foreground">{t("documents.quantityHint")}</p>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!valid || post.isPending} onClick={() => post.mutate()} data-testid="post-document">{t("documents.post")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewCountDialog({ open, onOpenChange, onOpened }: { open: boolean; onOpenChange: (o: boolean) => void; onOpened: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const warehouses = useWarehouses();
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [items, setItems] = useState<VariantOption[]>([]);
  const create = useMutation({
    mutationFn: () => api.post<StockDocumentDetail>("/api/v1/inventory/counts", { warehouseId, reason: reason || null, variantIds: items.map((i) => i.id) }),
    onSuccess: (d) => { void qc.invalidateQueries({ queryKey: key("inventory") }); onOpenChange(false); setItems([]); setReason(""); onOpened(d.document.id); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("documents.newCount")}</DialogTitle><DialogDescription>{t("documents.countHint")}</DialogDescription></DialogHeader>
        <FieldGroup>
          <IdSelect id="cnt-wh" label={t("stock.warehouse")} value={warehouseId} onChange={setWarehouseId} noneLabel="—"
            options={(warehouses.data ?? []).filter((w) => w.status === "ACTIVE" && w.canOperate).map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} />
          <TextField id="cnt-reason" label={`${t("documents.reason")} (${t("common.optional")})`} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div>
            <p className="mb-1 text-sm font-medium">{t("documents.countItems")}</p>
            <VariantPicker value={null} onChange={(v) => setItems((xs) => (xs.some((x) => x.id === v.id) ? xs : [...xs, v]))} />
            <div className="mt-2 flex flex-wrap gap-1">
              {items.map((i) => <Badge key={i.id} variant="secondary" className="cursor-pointer" onClick={() => setItems((xs) => xs.filter((x) => x.id !== i.id))}>{i.label} ×</Badge>)}
            </div>
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!warehouseId || create.isPending} onClick={() => create.mutate()}>{t("common.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DocumentSheet({ documentId, onClose }: { documentId: string | null; onClose: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const valuation = useQuery({ queryKey: key("inventory", "valuation"), queryFn: () => api.get<Valuation>("/api/v1/inventory/valuation"), enabled: !!documentId });
  const currency = valuation.data?.currency ?? "VND";
  const detail = useQuery({ queryKey: key("inventory", "document", documentId), queryFn: () => api.get<StockDocumentDetail>(`/api/v1/inventory/documents/${documentId}`), enabled: !!documentId });
  const d = detail.data;
  const isCount = d?.document.type === "COUNT" && d.document.status === "DRAFT";
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<string | null>(null);
  const [extra, setExtra] = useState<VariantOption | null>(null);
  if (d && shown !== d.document.id + d.lines.map((l) => l.quantity).join(",")) {
    setShown(d.document.id + d.lines.map((l) => l.quantity).join(","));
    setCounts(Object.fromEntries(d.lines.map((l) => [l.variantId, String(l.quantity)])));
  }
  const refresh = () => { void qc.invalidateQueries({ queryKey: key("inventory") }); };
  const saveCounts = useMutation({
    mutationFn: () => api.put(`/api/v1/inventory/counts/${documentId}/lines`, {
      lines: [...Object.entries(counts).filter(([, v]) => v !== "").map(([variantId, v]) => ({ variantId, counted: Number(v) })),
        ...(extra ? [{ variantId: extra.id, counted: 0 }] : [])],
    }),
    onSuccess: () => { toast.success(t("common.saved")); setExtra(null); refresh(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const postCount = useMutation({
    mutationFn: async () => { await api.put(`/api/v1/inventory/counts/${documentId}/lines`, { lines: Object.entries(counts).filter(([, v]) => v !== "").map(([variantId, v]) => ({ variantId, counted: Number(v) })) }); return api.post(`/api/v1/inventory/counts/${documentId}/post`); },
    onSuccess: () => { toast.success(t("documents.posted", { number: d!.document.number })); refresh(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const cancelCount = useMutation({
    mutationFn: () => api.post(`/api/v1/inventory/counts/${documentId}/cancel`),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Sheet open={!!documentId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>{d ? `${d.document.number} · ${t(`documents.types.${d.document.type}`)}` : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>
            {d.document.warehouseCode}{d.document.targetWarehouseCode && ` → ${d.document.targetWarehouseCode}`} · {formatDateTime(d.document.postedAt ?? d.document.createdAt, locale)}
            {d.document.reason && ` · ${d.document.reason}`}
          </SheetDescription>}
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={d.document.status === "POSTED" ? "COMPLETED" : d.document.status}>{t(`documents.statuses.${d.document.status}`)}</StatusBadge>
                {d.document.referenceType && <Badge variant="outline">{t(`documents.references.${d.document.referenceType}`)}</Badge>}
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>{t("stock.item")}</TableHead>
                  {d.document.type === "COUNT" && <TableHead>{t("documents.expected")}</TableHead>}
                  <TableHead>{d.document.type === "COUNT" ? t("documents.counted") : t("documents.units")}</TableHead>
                  {d.document.type === "COUNT" && <TableHead>{t("documents.difference")}</TableHead>}
                  <TableHead>{t("documents.unitCost")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.lines.map((l) => {
                    const counted = counts[l.variantId] ?? String(l.quantity);
                    const diff = l.expectedQuantity != null && counted !== "" ? Number(counted) - l.expectedQuantity : null;
                    return (
                      <TableRow key={l.variantId}>
                        <TableCell>{l.variantLabel}<span className="ml-1 text-xs text-muted-foreground">{l.unit}</span></TableCell>
                        {d.document.type === "COUNT" && <TableCell className="tabular-nums">{l.expectedQuantity ?? "—"}</TableCell>}
                        <TableCell className="tabular-nums">
                          {isCount ? <Input className="h-8 w-24" inputMode="numeric" aria-label={`${t("documents.counted")} ${l.variantLabel ?? ""}`} value={counted}
                            onChange={(e) => setCounts((c) => ({ ...c, [l.variantId]: e.target.value.replace(/[^0-9]/g, "") }))} /> : formatNumber(l.quantity, locale)}
                        </TableCell>
                        {d.document.type === "COUNT" && <TableCell className={diff ? "tabular-nums text-amber-600" : "tabular-nums"}>{diff == null ? "—" : diff > 0 ? `+${diff}` : diff}</TableCell>}
                        <TableCell className="tabular-nums">{formatCost(l.unitCost, currency, locale)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {isCount && (
                <div className="space-y-3 rounded-md border p-3">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-60 flex-1"><VariantPicker value={extra} onChange={setExtra} /></div>
                    <Button variant="outline" disabled={saveCounts.isPending} onClick={() => saveCounts.mutate()}>{t("documents.saveCounts")}</Button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {d.canPost && (
                      <ConfirmDialog destructive={false} trigger={<Button data-testid="post-count">{t("documents.postCount")}</Button>} title={t("documents.postCount")}
                        description={t("documents.postCountConfirm", { number: d.document.number })} onConfirm={() => postCount.mutate()} />
                    )}
                    <Button variant="ghost" className="text-destructive" onClick={() => cancelCount.mutate()}>{t("documents.cancelCount")}</Button>
                  </div>
                </div>
              )}
              {d.movements.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-medium">{t("documents.movements")}</p>
                  <MovementsTable rows={d.movements} currency={currency} />
                </div>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<StockDocumentRow>();

export function DocumentsView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  const warehouses = useWarehouses();
  const [type, setType] = useState<string>("ALL");
  const [warehouseId, setWarehouseId] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "createdAt", dir: "desc" });
  const [openDoc, setOpenDoc] = useState<string | null>(null);
  const [newDoc, setNewDoc] = useState(false);
  const [newCount, setNewCount] = useState(false);
  const filters = { type: type === "ALL" ? undefined : type, warehouseId: warehouseId === "ALL" ? undefined : warehouseId };
  const list = useQuery({
    queryKey: key("inventory", "documents", { filters, page, sort }),
    queryFn: () => api.get<Page<StockDocumentRow>>("/api/v1/inventory/documents", { query: { ...filters, page, size: 25, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("number", { header: t("documents.number"), cell: (c) => <button type="button" className="font-mono text-xs hover:underline" onClick={() => setOpenDoc(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("type", { header: t("documents.type"), cell: (c) => t(`documents.types.${c.getValue()}`) }),
    helper.accessor("warehouseCode", { header: t("stock.warehouse"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}{c.row.original.targetWarehouseCode && ` → ${c.row.original.targetWarehouseCode}`}</span> }),
    helper.accessor("units", { header: t("documents.units"), cell: (c) => <span className="tabular-nums">{formatNumber(c.getValue(), locale)} ({c.row.original.lineCount})</span> }),
    helper.accessor("reason", { header: t("documents.reason"), cell: (c) => (
      <span className="text-muted-foreground">{c.getValue() ?? (c.row.original.referenceType ? t(`documents.references.${c.row.original.referenceType}`) : "—")}</span>
    ) }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue() === "POSTED" ? "COMPLETED" : c.getValue()}>{t(`documents.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("createdAt", { header: t("common.createdAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
  ]), [t, locale]);
  const canCreate = canAnyScope("inventory:create") || canAnyScope("inventory:approve");
  return (
    <div>
      <PageHeader title={t("documents.title")} description={t("documents.subtitle")} actions={canCreate && (
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setNewCount(true)}><ClipboardList className="size-4" />{t("documents.newCount")}</Button>
          <Button data-testid="new-document" onClick={() => setNewDoc(true)}><Plus className="size-4" />{t("documents.new")}</Button>
        </div>
      )} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Select value={type} onValueChange={(v) => { setType(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("documents.type")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              {(["RECEIPT", "ISSUE", "TRANSFER", "ADJUSTMENT", "COUNT"] as DocumentType[]).map((v) => <SelectItem key={v} value={v}>{t(`documents.types.${v}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={warehouseId} onValueChange={(v) => { setWarehouseId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-56" aria-label={t("stock.warehouse")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("stock.allWarehouses")}</SelectItem>
              {(warehouses.data ?? []).map((w) => <SelectItem key={w.id} value={w.id}>{w.code} · {w.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("documents.empty")} sortable={["number", "createdAt"]} sort={sort} onSortChange={setSort}
          rowTestId="document-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <NewDocumentDialog open={newDoc} onOpenChange={setNewDoc} onPosted={setOpenDoc} />
      <NewCountDialog open={newCount} onOpenChange={setNewCount} onOpened={setOpenDoc} />
      <DocumentSheet documentId={openDoc} onClose={() => setOpenDoc(null)} />
    </div>
  );
}
