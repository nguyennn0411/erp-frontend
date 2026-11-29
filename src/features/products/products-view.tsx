"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Page, ProductDetail, ProductRow } from "@/types/api";

import { EnumSelect, formatMoney, StatusBadge } from "../hr/shared";
import { useStores } from "../stores/stores-view";

function ProductSheet({ productId, onClose }: { productId: string | null; onClose: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const detail = useQuery({ queryKey: key("products", productId, "detail"), queryFn: () => api.get<ProductDetail>(`/api/v1/products/${productId}`), enabled: !!productId });
  const d = detail.data;
  const [shown, setShown] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ProductDetail["status"]>("ACTIVE");
  if (d && shown !== d.version) {
    setShown(d.version);
    setName(d.name);
    setStatus(d.status);
  }
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/products/${productId}`, { name, description: d!.description, vendor: d!.vendor, productType: d!.productType, status, version: d!.version }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("products") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Sheet open={!!productId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{d?.name ?? t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{d.vendor ?? "—"} · {d.productType ?? "—"} · {t(`products.sources.${d.source}`)}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              {can("product:update") && (
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-60 flex-1"><TextField id="pr-name" label={t("products.edit")} value={name} onChange={(e) => setName(e.target.value)} /></div>
                  <div className="w-40"><EnumSelect id="pr-status" label={t("common.status")} value={status} values={["ACTIVE", "DRAFT", "ARCHIVED"] as const}
                    labelOf={(v) => t(`products.statuses.${v}`)} onChange={setStatus} /></div>
                  <Button disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
                </div>
              )}
              <div>
                <p className="mb-2 text-sm font-medium">{t("products.variants")}</p>
                <Table>
                  <TableHeader><TableRow><TableHead>SKU</TableHead><TableHead>{t("common.name")}</TableHead><TableHead>{t("orders.store")}</TableHead>
                    <TableHead>{t("products.price")}</TableHead><TableHead>{t("products.inventory")}</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.variants.flatMap((v) => (v.listings.length ? v.listings : [null]).map((l, i) => (
                      <TableRow key={v.id + (l?.storeId ?? "") + i} className={l?.deleted ? "opacity-50" : ""}>
                        <TableCell className="font-mono text-xs">{i === 0 ? v.sku ?? "—" : ""}</TableCell>
                        <TableCell>{i === 0 ? v.title : ""}</TableCell>
                        <TableCell>{l ? <>{l.storeName}{l.deleted && <Badge variant="outline" className="ml-1">{t("products.deleted")}</Badge>}</> : "—"}</TableCell>
                        <TableCell>{l ? formatMoney(l.price, l.currency ?? "VND", locale) : "—"}</TableCell>
                        <TableCell>{l?.inventoryQuantity != null ? formatNumber(l.inventoryQuantity, locale) : "—"}</TableCell>
                      </TableRow>
                    )))}
                  </TableBody>
                </Table>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">{t("products.listings")}</p>
                <ul className="divide-y text-sm">
                  {d.listings.map((l) => (
                    <li key={l.storeId + l.externalId} className="flex justify-between py-2">
                      <span>{l.storeName} · {l.title} {l.deleted && <Badge variant="outline">{t("products.deleted")}</Badge>}</span>
                      <span className="text-xs text-muted-foreground">{l.status} · {l.externalUpdatedAt ? formatDateTime(l.externalUpdatedAt, locale) : "—"}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="text-xs text-muted-foreground">{t("products.phase4")}</p>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<ProductRow>();

export function ProductsView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const stores = useStores();
  const [q, setQ] = useState("");
  const [storeId, setStoreId] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "name", dir: "asc" });
  const [open, setOpen] = useState<string | null>(null);
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: key("products", { query, storeId, page, sort }),
    queryFn: () => api.get<Page<ProductRow>>("/api/v1/products", { query: { q: query, storeId: storeId === "ALL" ? undefined : storeId, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("name", { header: t("common.name"), cell: (c) => <button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("skus", { header: t("products.skus"), cell: (c) => <span className="font-mono text-xs">{c.getValue().join(", ") || "—"}</span> }),
    helper.accessor("variantCount", { header: t("products.variants") }),
    helper.accessor("storeCount", { header: t("products.stores") }),
    helper.accessor("vendor", { header: t("products.vendor"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue() === "ARCHIVED" ? "INACTIVE" : c.getValue()}>{t(`products.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("updatedAt", { header: t("common.updatedAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("products.title")} description={t("products.subtitle")} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={storeId} onValueChange={(v) => { setStoreId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-52" aria-label={t("orders.store")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("orders.allStores")}</SelectItem>
              {(stores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("products.empty")} sortable={["name", "status", "updatedAt"]} sort={sort} onSortChange={setSort}
          rowTestId="product-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <ProductSheet productId={open} onClose={() => setOpen(null)} />
    </div>
  );
}
