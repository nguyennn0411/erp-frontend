"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Star } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Page, SupplierDetail, SupplierProfile, SupplierRow, SupplierStatus, VariantOption } from "@/types/api";

import { EnumSelect, StatusBadge } from "../hr/shared";
import { formatCost, VariantPicker } from "../inventory/shared";

export function useSupplierOptions(activeOnly = true) {
  const key = useCompanyKey();
  const { can } = useSession();
  return useQuery({
    queryKey: key("suppliers", "options", activeOnly),
    queryFn: () => api.get<Page<SupplierRow>>("/api/v1/suppliers", { query: { size: 100, status: activeOnly ? "ACTIVE" : undefined } }),
    enabled: can("supplier:read"),
  });
}

export function Rating({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex items-center gap-0.5 tabular-nums"><Star className="size-3.5 fill-amber-400 text-amber-400" />{value.toFixed(1)}</span>;
}

const EMPTY: SupplierProfile = { code: "", name: "", taxCode: null, email: null, phone: null, address: null, contactName: null,
  paymentTermsDays: 0, currency: "VND", status: "ACTIVE", notes: null };

function SupplierDialog({ supplier, open, onOpenChange, onSaved }: {
  supplier: SupplierDetail | null; open: boolean; onOpenChange: (o: boolean) => void; onSaved: (id: string) => void;
}) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [shown, setShown] = useState<string | null>(null);
  const [p, setP] = useState<SupplierProfile>(EMPTY);
  const marker = open ? (supplier?.id ?? "new") + (supplier?.version ?? "") : null;
  if (marker !== shown) { setShown(marker); setP(supplier?.profile ?? EMPTY); }
  const set = (patch: Partial<SupplierProfile>) => setP((x) => ({ ...x, ...patch }));
  const validCode = /^[A-Za-z0-9_-]+$/.test(p.code);
  const validCurrency = /^[A-Za-z]{3}$/.test(p.currency);
  const save = useMutation({
    mutationFn: () => supplier ? api.put<SupplierDetail>(`/api/v1/suppliers/${supplier.id}`, { ...p, version: supplier.version })
      : api.post<SupplierDetail>("/api/v1/suppliers", p),
    onSuccess: (d) => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("suppliers") }); onOpenChange(false); onSaved(d.id); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{supplier ? t("suppliers.edit") : t("suppliers.add")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
            <TextField id="sp-code" label={t("common.code")} value={p.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })}
              error={p.code && !validCode ? t("validation.code") : undefined} />
            <TextField id="sp-name" label={t("common.name")} value={p.name} onChange={(e) => set({ name: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField id="sp-tax" label={t("suppliers.taxCode")} value={p.taxCode ?? ""} onChange={(e) => set({ taxCode: e.target.value || null })} />
            <TextField id="sp-currency" label={t("suppliers.currency")} value={p.currency} onChange={(e) => set({ currency: e.target.value.toUpperCase() })}
              error={validCurrency ? undefined : t("validation.currency")} />
            <TextField id="sp-terms" label={t("suppliers.paymentTerms")} inputMode="numeric" value={String(p.paymentTermsDays)}
              onChange={(e) => set({ paymentTermsDays: Math.min(365, Number(e.target.value.replace(/[^0-9]/g, "") || 0)) })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField id="sp-contact" label={t("suppliers.contact")} value={p.contactName ?? ""} onChange={(e) => set({ contactName: e.target.value || null })} />
            <TextField id="sp-email" type="email" label={t("common.email")} value={p.email ?? ""} onChange={(e) => set({ email: e.target.value || null })} />
            <TextField id="sp-phone" label={t("common.phone")} value={p.phone ?? ""} onChange={(e) => set({ phone: e.target.value || null })} />
          </div>
          <TextField id="sp-address" label={t("common.address")} value={p.address ?? ""} onChange={(e) => set({ address: e.target.value || null })} />
          {supplier && <EnumSelect id="sp-status" label={t("common.status")} value={p.status} values={["ACTIVE", "INACTIVE"] as SupplierStatus[]}
            labelOf={(v) => t(`suppliers.statuses.${v}`)} onChange={(v) => set({ status: v })} />}
          <div><label htmlFor="sp-notes" className="text-sm font-medium">{t("suppliers.notes")}</label>
            <Textarea id="sp-notes" rows={2} value={p.notes ?? ""} onChange={(e) => set({ notes: e.target.value || null })} /></div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!validCode || !p.name.trim() || !validCurrency || save.isPending} onClick={() => save.mutate()} data-testid="save-supplier">{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SupplierSheet({ supplierId, onClose, onEdit }: { supplierId: string | null; onClose: () => void; onEdit: (d: SupplierDetail) => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const detail = useQuery({ queryKey: key("suppliers", supplierId), queryFn: () => api.get<SupplierDetail>(`/api/v1/suppliers/${supplierId}`), enabled: !!supplierId });
  const d = detail.data;
  const [variant, setVariant] = useState<VariantOption | null>(null);
  const [price, setPrice] = useState("");
  const [supplierSku, setSupplierSku] = useState("");
  const [lead, setLead] = useState("");
  const [quality, setQuality] = useState("5");
  const [delivery, setDelivery] = useState("5");
  const [comment, setComment] = useState("");
  const refresh = (x: SupplierDetail) => { qc.setQueryData(key("suppliers", supplierId), x); void qc.invalidateQueries({ queryKey: key("suppliers") }); };
  const onError = (e: unknown) => toast.error(errorMessage(e, tDynamic));
  const upsert = useMutation({
    mutationFn: () => api.put<SupplierDetail>(`/api/v1/suppliers/${supplierId}/products`, { variantId: variant!.id, unitPrice: Number(price),
      supplierSku: supplierSku || null, leadTimeDays: lead === "" ? null : Number(lead) }),
    onSuccess: (x) => { refresh(x); setVariant(null); setPrice(""); setSupplierSku(""); setLead(""); }, onError,
  });
  const removeOffer = useMutation({ mutationFn: (variantId: string) => api.delete<SupplierDetail>(`/api/v1/suppliers/${supplierId}/products/${variantId}`), onSuccess: refresh, onError });
  const review = useMutation({
    mutationFn: () => api.post<SupplierDetail>(`/api/v1/suppliers/${supplierId}/reviews`, { qualityRating: Number(quality), deliveryRating: Number(delivery), comment: comment || null }),
    onSuccess: (x) => { refresh(x); setComment(""); }, onError,
  });
  return (
    <Sheet open={!!supplierId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{d ? `${d.profile.code} · ${d.profile.name}` : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{[d.profile.contactName, d.profile.email, d.profile.phone].filter(Boolean).join(" · ") || "—"}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <StatusBadge status={d.profile.status}>{t(`suppliers.statuses.${d.profile.status}`)}</StatusBadge>
                <span>{t("suppliers.currency")}: {d.profile.currency}</span>
                <span>{t("suppliers.paymentTerms")}: {d.profile.paymentTermsDays}</span>
                <span>{t("suppliers.quality")}: <Rating value={d.qualityRating} /></span>
                <span>{t("suppliers.delivery")}: <Rating value={d.deliveryRating} /></span>
                {can("supplier:update") && <Button size="sm" variant="outline" onClick={() => onEdit(d)}>{t("common.edit")}</Button>}
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">{t("suppliers.priceList")}</p>
                <Table>
                  <TableHeader><TableRow><TableHead>{t("stock.item")}</TableHead><TableHead>{t("suppliers.supplierSku")}</TableHead>
                    <TableHead>{t("suppliers.price")}</TableHead><TableHead>{t("suppliers.leadTime")}</TableHead><TableHead /></TableRow></TableHeader>
                  <TableBody>
                    {d.products.map((o) => (
                      <TableRow key={o.variantId}>
                        <TableCell>{o.variantLabel}</TableCell>
                        <TableCell className="font-mono text-xs">{o.supplierSku ?? "—"}</TableCell>
                        <TableCell className="tabular-nums">{formatCost(o.unitPrice, o.currency, locale)}</TableCell>
                        <TableCell>{o.leadTimeDays ?? "—"}</TableCell>
                        <TableCell>{can("supplier:update") && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeOffer.mutate(o.variantId)}>{t("common.delete")}</Button>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {can("supplier:update") && (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <div className="min-w-56 flex-1"><VariantPicker value={variant} onChange={setVariant} /></div>
                    <Input className="w-32" inputMode="decimal" aria-label={t("suppliers.price")} placeholder={`${t("suppliers.price")} (${d.profile.currency})`} value={price}
                      onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ""))} />
                    <Input className="w-28" aria-label={t("suppliers.supplierSku")} placeholder={t("suppliers.supplierSku")} value={supplierSku} onChange={(e) => setSupplierSku(e.target.value)} />
                    <Input className="w-24" inputMode="numeric" aria-label={t("suppliers.leadTime")} placeholder={t("suppliers.leadTime")} value={lead}
                      onChange={(e) => setLead(e.target.value.replace(/[^0-9]/g, ""))} />
                    <Button variant="outline" disabled={!variant || price === "" || upsert.isPending} onClick={() => upsert.mutate()}>{t("suppliers.addPrice")}</Button>
                  </div>
                )}
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">{t("suppliers.reviews")}</p>
                {d.reviews.length === 0 ? <p className="text-sm text-muted-foreground">{t("suppliers.noReviews")}</p> : (
                  <ul className="divide-y text-sm">
                    {d.reviews.map((r) => (
                      <li key={r.id} className="py-2">
                        <div className="flex justify-between">
                          <span>{t("suppliers.quality")} <Rating value={r.qualityRating} /> · {t("suppliers.delivery")} <Rating value={r.deliveryRating} /></span>
                          <span className="text-xs text-muted-foreground">{r.reviewerName} · {formatDate(r.createdAt, locale)}</span>
                        </div>
                        {r.comment && <p className="mt-1 text-muted-foreground">{r.comment}</p>}
                      </li>
                    ))}
                  </ul>
                )}
                {can("supplier:create") && (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <div className="w-32"><EnumSelect id="rv-q" label={t("suppliers.quality")} value={quality} values={["5", "4", "3", "2", "1"] as const} labelOf={(v) => `${v} ★`} onChange={setQuality} /></div>
                    <div className="w-32"><EnumSelect id="rv-d" label={t("suppliers.delivery")} value={delivery} values={["5", "4", "3", "2", "1"] as const} labelOf={(v) => `${v} ★`} onChange={setDelivery} /></div>
                    <Input className="min-w-48 flex-1" aria-label={t("suppliers.comment")} placeholder={t("suppliers.comment")} value={comment} onChange={(e) => setComment(e.target.value)} />
                    <Button variant="outline" disabled={review.isPending} onClick={() => review.mutate()}>{t("suppliers.review")}</Button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<SupplierRow>();

export function SuppliersView() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "name", dir: "asc" });
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<SupplierDetail | null>(null);
  const [dialog, setDialog] = useState(false);
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: key("suppliers", { query, status, page, sort }),
    queryFn: () => api.get<Page<SupplierRow>>("/api/v1/suppliers", { query: { q: query, status: status === "ALL" ? undefined : status, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/suppliers/${id}`),
    onSuccess: () => { toast.success(t("common.deleted")); void qc.invalidateQueries({ queryKey: key("suppliers") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("code", { header: t("common.code"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    helper.accessor("name", { header: t("common.name"), cell: (c) => <button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("email", { header: t("common.email"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("currency", { header: t("suppliers.currency") }),
    helper.accessor("qualityRating", { header: t("suppliers.quality"), cell: (c) => <Rating value={c.getValue()} /> }),
    helper.accessor("deliveryRating", { header: t("suppliers.delivery"), cell: (c) => <Rating value={c.getValue()} /> }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`suppliers.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.display({ id: "actions", header: "", cell: (c) => can("supplier:delete") && (
      <ConfirmDialog trigger={<Button variant="ghost" size="sm" className="text-destructive">{t("common.delete")}</Button>} title={t("common.delete")}
        description={t("suppliers.deleteConfirm", { name: c.row.original.name })} onConfirm={() => remove.mutate(c.row.original.id)} />
    ) }),
  ]), [t, can, remove]);
  return (
    <div>
      <PageHeader title={t("suppliers.title")} description={t("suppliers.subtitle")}
        actions={can("supplier:create") && <Button data-testid="create-supplier" onClick={() => { setEditing(null); setDialog(true); }}><Plus className="size-4" />{t("suppliers.add")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              <SelectItem value="ACTIVE">{t("suppliers.statuses.ACTIVE")}</SelectItem>
              <SelectItem value="INACTIVE">{t("suppliers.statuses.INACTIVE")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("suppliers.empty")} sortable={["code", "name"]} sort={sort} onSortChange={setSort} rowTestId="supplier-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <SupplierSheet supplierId={open} onClose={() => setOpen(null)} onEdit={(d) => { setEditing(d); setDialog(true); }} />
      <SupplierDialog supplier={editing} open={dialog} onOpenChange={setDialog} onSaved={setOpen} />
    </div>
  );
}
