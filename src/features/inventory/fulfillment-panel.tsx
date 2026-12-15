"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { OrderFulfillment } from "@/types/api";

import { ShipDialog } from "../fulfillment/shared";
import { IdSelect, StatusBadge } from "../hr/shared";
import { useWarehouses } from "./shared";

const TONE: Record<OrderFulfillment["status"], string> = { OPEN: "OPEN", RESERVED: "SUBMITTED", PARTIAL: "IN_PROGRESS", FULFILLED: "COMPLETED", CANCELLED: "CANCELLED" };
const STORE_TONE: Record<string, "default" | "secondary" | "destructive" | "outline"> = { SYNCED: "default", PENDING: "outline", FAILED: "destructive", NOT_APPLICABLE: "secondary" };

/** Hold stock and record shipments for an order; shipments of store orders are pushed to the store with tracking. */
export function FulfillmentPanel({ orderId }: { orderId: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { canAnyScope, can } = useSession();
  const warehouses = useWarehouses();
  const status = useQuery({ queryKey: key("orders", orderId, "fulfillment"), queryFn: () => api.get<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment`),
    enabled: canAnyScope("inventory:read") || canAnyScope("order:read") || can("fulfillment:read") });
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [shipOpen, setShipOpen] = useState(false);
  const done = (s: OrderFulfillment) => { qc.setQueryData(key("orders", orderId, "fulfillment"), s); void qc.invalidateQueries({ queryKey: key("inventory") });
    void qc.invalidateQueries({ queryKey: key("fulfillment") }); };
  const onError = (e: unknown) => toast.error(errorMessage(e, tDynamic));
  const reserve = useMutation({ mutationFn: () => api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/reserve`, { warehouseId }), onSuccess: done, onError });
  const release = useMutation({ mutationFn: () => api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/release`), onSuccess: done, onError });
  const retry = useMutation({ mutationFn: (fid: string) => api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/${fid}/retry-store`), onSuccess: done, onError });
  if (status.isPending) return <TableSkeleton rows={2} />;
  if (status.error) return <ErrorState error={status.error} />;
  const s = status.data;
  const open = !s.cancelled && s.status !== "FULFILLED";
  const operable = (warehouses.data ?? []).filter((w) => w.status === "ACTIVE" && w.canOperate);
  const lines = Object.entries(qty).filter(([, v]) => v !== "" && Number(v) > 0).map(([orderItemId, v]) => ({ orderItemId, quantity: Number(v) }));
  return (
    <div className="space-y-3 rounded-md border p-3" data-testid="fulfillment-panel">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">{t("fulfillment.title")}</p>
        <StatusBadge status={TONE[s.status]}>{t(`fulfillment.statuses.${s.status}`)}</StatusBadge>
      </div>
      <Table>
        <TableHeader><TableRow><TableHead>{t("orders.items")}</TableHead><TableHead>{t("fulfillment.ordered")}</TableHead>
          <TableHead>{t("fulfillment.fulfilled")}</TableHead><TableHead>{t("fulfillment.reserved")}</TableHead><TableHead>{t("fulfillment.remaining")}</TableHead>
          {open && s.canOperate && <TableHead>{t("fulfillment.ship")}</TableHead>}</TableRow></TableHeader>
        <TableBody>
          {s.lines.map((l) => (
            <TableRow key={l.orderItemId}>
              <TableCell>{l.title}{!l.variantId && <span className="block text-xs text-muted-foreground">{t("fulfillment.unmapped")}</span>}</TableCell>
              <TableCell className="tabular-nums">{l.quantity}</TableCell>
              <TableCell className="tabular-nums">{l.fulfilled}</TableCell>
              <TableCell className="tabular-nums">{l.reserved || "—"}</TableCell>
              <TableCell className="tabular-nums">{l.remaining}</TableCell>
              {open && s.canOperate && (
                <TableCell>{l.remaining > 0 && (
                  <Input className="h-8 w-20" inputMode="numeric" placeholder={String(l.remaining)} aria-label={`${t("fulfillment.ship")} ${l.title}`}
                    value={qty[l.orderItemId] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [l.orderItemId]: e.target.value.replace(/[^0-9]/g, "") }))} />
                )}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {open && s.canOperate && (
        <div className="flex flex-wrap items-end gap-2">
          {canAnyScope("inventory:create") && operable.length > 0 && (
            <>
              <div className="w-56"><IdSelect id="ful-wh" label={t("fulfillment.warehouse")} value={warehouseId} onChange={setWarehouseId} noneLabel="—"
                options={operable.map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} /></div>
              <Button variant="outline" disabled={!warehouseId || reserve.isPending} onClick={() => reserve.mutate()}>{t("fulfillment.reserve")}</Button>
              {s.lines.some((l) => l.reserved > 0) && <Button variant="ghost" disabled={release.isPending} onClick={() => release.mutate()}>{t("fulfillment.release")}</Button>}
            </>
          )}
          <Button onClick={() => setShipOpen(true)} data-testid="ship-order">{lines.length ? t("fulfillment.ship") : t("fulfillment.shipAll")}</Button>
        </div>
      )}
      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">{t("fulfillment.shipments")}</p>
        {s.fulfillments.length === 0 ? <p className="text-sm text-muted-foreground">{t("fulfillment.none")}</p> : (
          <ul className="divide-y text-sm">
            {s.fulfillments.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5" data-testid="shipment">
                <span className="font-mono text-xs">{f.number}{f.warehouseCode && ` · ${f.warehouseCode}`}</span>
                <span className="text-xs text-muted-foreground">
                  {[f.trackingCompany, f.trackingNumber].filter(Boolean).join(" ")}{f.trackingUrl && <> · <a className="underline" href={f.trackingUrl} target="_blank" rel="noreferrer">↗</a></>} · {formatDateTime(f.createdAt, locale)}
                </span>
                <span className="flex items-center gap-1">
                  <Badge variant={STORE_TONE[f.storeStatus]} title={f.storeError ?? undefined} data-testid="store-status">{t(`ship.storeStatus.${f.storeStatus}`)}</Badge>
                  {f.storeStatus === "FAILED" && can("fulfillment:update") && <Button size="sm" variant="outline" onClick={() => retry.mutate(f.id)}>{t("ship.retry")}</Button>}
                </span>
                {f.storeStatus === "FAILED" && f.storeError && <p className="w-full text-xs text-destructive">{f.storeError}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("fulfillment.note")}</p>
      <ShipDialog orderId={orderId} orderName={s.orderName} open={shipOpen} onOpenChange={setShipOpen} lines={lines}
        onShipped={(x) => { done(x); setQty({}); }} />
    </div>
  );
}
