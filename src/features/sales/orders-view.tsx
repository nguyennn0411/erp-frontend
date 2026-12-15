"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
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
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { OrderDetail, OrderRow, Page } from "@/types/api";

import { formatMoney } from "../hr/shared";
import { Address, Personalisation } from "../fulfillment/shared";
import { FulfillmentPanel } from "../inventory/fulfillment-panel";
import { useStores } from "../stores/stores-view";

const FINANCIAL = ["PAID", "PENDING", "AUTHORIZED", "PARTIALLY_PAID", "PARTIALLY_REFUNDED", "REFUNDED", "VOIDED", "EXPIRED"];

export function OrderSheet({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const { t, locale } = useI18n();
  const { canAnyScope } = useSession();
  const key = useCompanyKey();
  const detail = useQuery({ queryKey: key("orders", orderId, "detail"), queryFn: () => api.get<OrderDetail>(`/api/v1/orders/${orderId}`), enabled: !!orderId });
  const d = detail.data;
  return (
    <Sheet open={!!orderId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{d ? `${d.order.name} · ${d.order.storeName ?? ""}` : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{formatDateTime(d.order.placedAt, locale)} · {d.order.customerName ?? d.order.email ?? "—"}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              <div className="flex flex-wrap gap-2">
                {d.order.financialStatus && <Badge variant="outline">{t("orders.financial")}: {d.order.financialStatus}</Badge>}
                {d.order.fulfillmentStatus && <Badge variant="outline">{t("orders.fulfillment")}: {d.order.fulfillmentStatus}</Badge>}
                {d.order.cancelledAt && <Badge variant="destructive">{t("orders.cancelled")}</Badge>}
              </div>
              <Table>
                <TableHeader><TableRow><TableHead>{t("orders.items")}</TableHead><TableHead>SKU</TableHead>
                  <TableHead>{t("orders.quantity")}</TableHead><TableHead>{t("orders.unitPrice")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.items.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell>{i.title}{i.variantTitle && <span className="text-muted-foreground"> · {i.variantTitle}</span>}
                        {i.variantId && <span className="ml-1 text-xs text-emerald-600" title={t("orders.linkedVariant")}>●</span>}
                        <Personalisation attributes={i.attributes ?? []} /></TableCell>
                      <TableCell className="font-mono text-xs">{i.sku ?? "—"}</TableCell>
                      <TableCell>{i.currentQuantity}{i.currentQuantity !== i.quantity && <span className="text-muted-foreground"> / {i.quantity}</span>}</TableCell>
                      <TableCell>{formatMoney(i.unitPrice, d.order.currency, locale)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {(d.shipping || d.note || d.shippingMethod) && (
                <div className="grid gap-3 rounded-md border p-3 text-sm sm:grid-cols-2" data-testid="order-shipping">
                  <div><p className="mb-1 text-xs font-medium text-muted-foreground">{t("board.shipTo")}</p><Address address={d.shipping} />
                    {d.shippingMethod && <p className="mt-1 text-xs text-muted-foreground">{d.shippingMethod}</p>}</div>
                  {d.note && <div><p className="mb-1 text-xs font-medium text-muted-foreground">{t("board.note")}</p><p className="whitespace-pre-wrap">{d.note}</p></div>}
                </div>
              )}
              <div className="space-y-1 text-right text-sm">
                <p>{t("orders.total")}: <b>{formatMoney(d.order.totalPrice, d.order.currency, locale)}</b></p>
                {Number(d.order.totalRefunded) > 0 && <p className="text-destructive">{t("orders.refunded")}: {formatMoney(d.order.totalRefunded, d.order.currency, locale)}</p>}
              </div>
              {(canAnyScope("inventory:read") || canAnyScope("inventory:create") || canAnyScope("fulfillment:read")) && <FulfillmentPanel orderId={d.order.id} />}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<OrderRow>();

export function OrdersView({ customerId, embedded }: { customerId?: string; embedded?: boolean }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  const stores = useStores();
  const [q, setQ] = useState("");
  const [storeId, setStoreId] = useState("ALL");
  const [financial, setFinancial] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "placedAt", dir: "desc" });
  const [open, setOpen] = useState<string | null>(null);
  const query = useDebounce(q, 300);
  const filters = { q: query, storeId: storeId === "ALL" ? undefined : storeId, financialStatus: financial === "ALL" ? undefined : financial, customerId };
  const list = useQuery({
    queryKey: key("orders", { ...filters, page, sort }),
    queryFn: () => api.get<Page<OrderRow>>("/api/v1/orders", { query: { ...filters, page, size: embedded ? 10 : 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("name", { header: t("orders.order"), cell: (c) => <button type="button" className="font-medium hover:underline" onClick={() => setOpen(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("storeName", { header: t("orders.store"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("placedAt", { header: t("orders.placedAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
    helper.accessor("customerName", { header: t("orders.customer"), cell: (c) => c.getValue() ?? c.row.original.email ?? "—" }),
    helper.accessor("financialStatus", { header: t("orders.financial"), cell: (c) => <Badge variant={c.getValue() === "PAID" ? "default" : "outline"}>{c.getValue() ?? "—"}</Badge> }),
    helper.accessor("fulfillmentStatus", { header: t("orders.fulfillment"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("totalPrice", { header: t("orders.total"), cell: (c) => (
      <span className={c.row.original.cancelledAt ? "text-muted-foreground line-through" : ""}>{formatMoney(c.getValue(), c.row.original.currency, locale)}</span>
    ) }),
  ]), [t, locale]);
  const content = (
    <Card className="gap-0 py-0">
      {!embedded && (
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={storeId} onValueChange={(v) => { setStoreId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-52" aria-label={t("orders.store")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("orders.allStores")}</SelectItem>
              {(stores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={financial} onValueChange={(v) => { setFinancial(v); setPage(0); }}>
            <SelectTrigger className="sm:w-52" aria-label={t("orders.financial")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              {FINANCIAL.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      )}
      <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
        onRetry={() => list.refetch()} emptyText={t("orders.empty")} sortable={["name", "placedAt", "totalPrice"]} sort={sort} onSortChange={setSort}
        rowTestId="order-row" />
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      <OrderSheet orderId={open} onClose={() => setOpen(null)} />
    </Card>
  );
  if (embedded) return content;
  return (
    <div>
      <PageHeader title={t("orders.title")} description={t("orders.subtitle")} actions={canAnyScope("order:export") && (
        <Button variant="outline" onClick={() => api.download("/api/v1/orders/export", filters, `orders-${new Date().toISOString().slice(0, 10)}.csv`).catch((e) => toast.error(errorMessage(e, tDynamic)))}>
          <Download className="size-4" />{t("common.export")}
        </Button>
      )} />
      {content}
    </div>
  );
}
