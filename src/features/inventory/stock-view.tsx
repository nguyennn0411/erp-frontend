"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Download, Warehouse as WarehouseIcon } from "lucide-react";
import { toast } from "sonner";

import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Balance, Page, Valuation } from "@/types/api";

import { formatMoney } from "../hr/shared";
import { formatCost, useWarehouses } from "./shared";

function ReorderDialog({ balance, onClose }: { balance: Balance | null; onClose: () => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [shown, setShown] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const marker = balance ? balance.warehouseId + balance.variantId : null;
  if (marker !== shown) {
    setShown(marker);
    setValue(balance?.reorderPoint != null ? String(balance.reorderPoint) : "");
  }
  const save = useMutation({
    mutationFn: () => api.put("/api/v1/inventory/reorder-points", { warehouseId: balance!.warehouseId, variantId: balance!.variantId,
      reorderPoint: value === "" ? null : Number(value) }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("inventory") }); onClose(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={!!balance} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("stock.setReorder")}</DialogTitle>
          <DialogDescription>{balance?.variantLabel} · {balance?.warehouseCode}</DialogDescription>
        </DialogHeader>
        <TextField id="reorder" label={t("stock.reorderPoint")} hint={t("stock.reorderHint")} inputMode="numeric" value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9]/g, ""))} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const helper = columnHelper<Balance>();

export function StockView() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const { can, canAnyScope } = useSession();
  const warehouses = useWarehouses();
  const [warehouseId, setWarehouseId] = useState("ALL");
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "updatedAt", dir: "desc" });
  const [reorder, setReorder] = useState<Balance | null>(null);
  const query = useDebounce(q, 300);
  const valuation = useQuery({ queryKey: key("inventory", "valuation"), queryFn: () => api.get<Valuation>("/api/v1/inventory/valuation") });
  const currency = valuation.data?.currency ?? "VND";
  const filters = { warehouseId: warehouseId === "ALL" ? undefined : warehouseId, q: query || undefined, lowOnly: lowOnly || undefined };
  const list = useQuery({
    queryKey: key("inventory", "balances", { filters, page, sort }),
    queryFn: () => api.get<Page<Balance>>("/api/v1/inventory/balances", { query: { ...filters, page, size: 25, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const canSetReorder = canAnyScope("warehouse:update");
  const columns = useMemo(() => helper.columns([
    helper.accessor("warehouseCode", { header: t("stock.warehouse"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    helper.accessor("variantLabel", { header: t("stock.item"), cell: (c) => (
      <span>{c.getValue()}{c.row.original.low && <Badge variant="destructive" className="ml-2" data-testid="low-stock">{t("stock.low")}</Badge>}</span>
    ) }),
    helper.accessor("onHand", { header: t("stock.onHand"), cell: (c) => <span className={c.getValue() < 0 ? "text-destructive tabular-nums" : "tabular-nums"}>{formatNumber(c.getValue(), locale)}</span> }),
    helper.accessor("reserved", { header: t("stock.reserved"), cell: (c) => <span className="tabular-nums">{formatNumber(c.getValue(), locale)}</span> }),
    helper.accessor("available", { header: t("stock.available"), cell: (c) => <b className="tabular-nums" data-testid="available">{formatNumber(c.getValue(), locale)}</b> }),
    helper.accessor("avgCost", { header: t("stock.avgCost"), cell: (c) => <span className="tabular-nums">{formatCost(c.getValue(), currency, locale)}</span> }),
    helper.accessor("value", { header: t("stock.value"), cell: (c) => <span className="tabular-nums">{formatMoney(c.getValue(), currency, locale)}</span> }),
    helper.accessor("reorderPoint", { header: t("stock.reorderPoint"), cell: (c) => canSetReorder
      ? <button type="button" className="tabular-nums underline-offset-2 hover:underline" onClick={() => setReorder(c.row.original)}>{c.getValue() ?? "—"}</button>
      : (c.getValue() ?? "—") }),
    helper.accessor("shopifyQuantity", { header: () => <span title={t("stock.shopifyHint")}>{t("stock.shopify")}</span>,
      cell: (c) => <span className="tabular-nums text-muted-foreground">{c.getValue() ?? "—"}</span> }),
  ]), [t, locale, currency, canSetReorder]);
  return (
    <div>
      <PageHeader title={t("stock.title")} description={t("stock.subtitle")} actions={can("inventory:export") && (
        <Button variant="outline" onClick={() => api.download("/api/v1/inventory/balances/export", { warehouseId: filters.warehouseId, lowOnly: filters.lowOnly },
          `inventory-${new Date().toISOString().slice(0, 10)}.csv`).catch((e) => toast.error(errorMessage(e, tDynamic)))}>
          <Download className="size-4" />{t("common.export")}
        </Button>
      )} />
      {valuation.data && (
        <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="valuation">
          <Card>
            <CardHeader className="pb-2"><CardDescription>{t("stock.totalValue")}</CardDescription></CardHeader>
            <CardContent>
              <div className="text-2xl font-semibold tabular-nums">{formatMoney(valuation.data.totalValue, currency, locale)}</div>
              <p className="mt-1 text-xs text-muted-foreground">{t("stock.valuationNote", { currency })}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2"><CardDescription>{t("stock.lowStock")}</CardDescription>
              <AlertTriangle className="size-4 text-muted-foreground" /></CardHeader>
            <CardContent>
              <button type="button" className="text-2xl font-semibold tabular-nums hover:underline" onClick={() => { setLowOnly(true); setPage(0); }}>
                {formatNumber(valuation.data.lowStock, locale)}
              </button>
            </CardContent>
          </Card>
          {valuation.data.warehouses.slice(0, 2).map((w) => (
            <Card key={w.warehouseId}>
              <CardHeader className="flex flex-row items-center justify-between pb-2"><CardDescription>{w.warehouseCode} · {w.warehouseName}</CardDescription>
                <WarehouseIcon className="size-4 text-muted-foreground" /></CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold tabular-nums">{formatMoney(w.value, currency, locale)}</div>
                <p className="mt-1 text-xs text-muted-foreground">{formatNumber(w.units, locale)} · {w.skus} SKU</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <Input placeholder={t("catalog.searchVariant")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={warehouseId} onValueChange={(v) => { setWarehouseId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-56" aria-label={t("stock.warehouse")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("stock.allWarehouses")}</SelectItem>
              {(warehouses.data ?? []).map((w) => <SelectItem key={w.id} value={w.id}>{w.code} · {w.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2">
            <Switch id="low-only" checked={lowOnly} onCheckedChange={(v) => { setLowOnly(v); setPage(0); }} />
            <Label htmlFor="low-only">{t("stock.lowOnly")}</Label>
          </div>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.warehouseId + r.variantId} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("stock.empty")} sortable={["onHand", "updatedAt"]} sort={sort} onSortChange={setSort}
          rowTestId="balance-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <ReorderDialog balance={reorder} onClose={() => setReorder(null)} />
    </div>
  );
}
