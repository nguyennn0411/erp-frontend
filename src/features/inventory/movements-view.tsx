"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { Pagination } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { Movement, MovementType, Page, Valuation, VariantOption } from "@/types/api";

import { formatCost, useWarehouses, VariantPicker } from "./shared";

const TYPES: MovementType[] = ["RECEIPT", "ISSUE", "TRANSFER_OUT", "TRANSFER_IN", "ADJUSTMENT", "SALE"];

export function MovementsTable({ rows, currency }: { rows: Movement[]; currency: string }) {
  const { t, locale } = useI18n();
  return (
    <Table>
      <TableHeader><TableRow><TableHead>{t("movements.time")}</TableHead><TableHead>{t("movements.type")}</TableHead>
        <TableHead>{t("stock.warehouse")}</TableHead><TableHead>{t("stock.item")}</TableHead><TableHead>{t("movements.quantity")}</TableHead>
        <TableHead>{t("documents.unitCost")}</TableHead><TableHead>{t("movements.after")}</TableHead><TableHead>{t("movements.avgAfter")}</TableHead></TableRow></TableHeader>
      <TableBody>
        {rows.map((m) => (
          <TableRow key={m.id} data-testid="movement-row">
            <TableCell className="whitespace-nowrap text-xs">{formatDateTime(m.occurredAt, locale)}</TableCell>
            <TableCell>{t(`movements.types.${m.type}`)}</TableCell>
            <TableCell className="font-mono text-xs">{m.warehouseCode}</TableCell>
            <TableCell>{m.variantLabel}</TableCell>
            <TableCell className={m.quantity < 0 ? "tabular-nums text-destructive" : "tabular-nums text-emerald-700 dark:text-emerald-400"}>
              {m.quantity > 0 ? `+${formatNumber(m.quantity, locale)}` : formatNumber(m.quantity, locale)}
            </TableCell>
            <TableCell className="tabular-nums">{formatCost(m.unitCost, currency, locale)}</TableCell>
            <TableCell className="tabular-nums">{formatNumber(m.onHandAfter, locale)}</TableCell>
            <TableCell className="tabular-nums">{formatCost(m.avgCostAfter, currency, locale)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function MovementsView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const warehouses = useWarehouses();
  const [warehouseId, setWarehouseId] = useState("ALL");
  const [type, setType] = useState("ALL");
  const [variant, setVariant] = useState<VariantOption | null>(null);
  const [page, setPage] = useState(0);
  const valuation = useQuery({ queryKey: key("inventory", "valuation"), queryFn: () => api.get<Valuation>("/api/v1/inventory/valuation") });
  const filters = { warehouseId: warehouseId === "ALL" ? undefined : warehouseId, type: type === "ALL" ? undefined : type, variantId: variant?.id };
  const list = useQuery({
    queryKey: key("inventory", "movements", { filters, page }),
    queryFn: () => api.get<Page<Movement>>("/api/v1/inventory/movements", { query: { ...filters, page, size: 50 } }),
    placeholderData: keepPreviousData,
  });
  return (
    <div>
      <PageHeader title={t("movements.title")} description={t("movements.subtitle")} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <Select value={warehouseId} onValueChange={(v) => { setWarehouseId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-56" aria-label={t("stock.warehouse")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("stock.allWarehouses")}</SelectItem>
              {(warehouses.data ?? []).map((w) => <SelectItem key={w.id} value={w.id}>{w.code} · {w.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={type} onValueChange={(v) => { setType(v); setPage(0); }}>
            <SelectTrigger className="sm:w-44" aria-label={t("movements.type")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              {TYPES.map((v) => <SelectItem key={v} value={v}>{t(`movements.types.${v}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <div className="sm:w-80"><VariantPicker value={variant} onChange={(v) => { setVariant(v); setPage(0); }} /></div>
          {variant && <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => setVariant(null)}>{t("common.all")}</button>}
        </div>
        {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} />
          : list.data.items.length === 0 ? <EmptyState title={t("movements.empty")} />
            : <MovementsTable rows={list.data.items} currency={valuation.data?.currency ?? "VND"} />}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
    </div>
  );
}
