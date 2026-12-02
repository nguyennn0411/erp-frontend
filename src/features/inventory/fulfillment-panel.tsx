"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { TextField } from "@/components/common/form-field";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { OrderFulfillment } from "@/types/api";

import { IdSelect, StatusBadge } from "../hr/shared";
import { requestId, useWarehouses } from "./shared";

const TONE: Record<OrderFulfillment["status"], string> = { OPEN: "OPEN", RESERVED: "SUBMITTED", PARTIAL: "IN_PROGRESS", FULFILLED: "COMPLETED", CANCELLED: "CANCELLED" };

/** Reserve / ship an order from an ERP warehouse (does not change the order's status in Shopify). */
export function FulfillmentPanel({ orderId }: { orderId: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { canAnyScope } = useSession();
  const warehouses = useWarehouses();
  const status = useQuery({ queryKey: key("orders", orderId, "fulfillment"), queryFn: () => api.get<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment`),
    enabled: canAnyScope("inventory:read") || canAnyScope("order:read") });
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const done = (s: OrderFulfillment) => { qc.setQueryData(key("orders", orderId, "fulfillment"), s); void qc.invalidateQueries({ queryKey: key("inventory") }); };
  const reserve = useMutation({
    mutationFn: () => api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/reserve`, { warehouseId }),
    onSuccess: done, onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const release = useMutation({
    mutationFn: () => api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/release`),
    onSuccess: done, onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const ship = useMutation({
    mutationFn: () => {
      const lines = Object.entries(qty).filter(([, v]) => v !== "" && Number(v) > 0).map(([orderItemId, v]) => ({ orderItemId, quantity: Number(v) }));
      return api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/ship`, { warehouseId, requestId: requestId(),
        trackingCompany: carrier || null, trackingNumber: tracking || null, lines: lines.length ? lines : null });
    },
    onSuccess: (s) => { done(s); setQty({}); setTracking(""); toast.success(t("common.saved")); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  if (status.isPending) return <TableSkeleton rows={2} />;
  if (status.error) return <ErrorState error={status.error} />;
  const s = status.data;
  const open = !s.cancelled && s.status !== "FULFILLED";
  const operable = (warehouses.data ?? []).filter((w) => w.status === "ACTIVE" && w.canOperate);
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
              <TableCell>{l.title}{!l.variantId && <span className="block text-xs text-amber-600">{t("fulfillment.unmapped")}</span>}</TableCell>
              <TableCell className="tabular-nums">{l.quantity}</TableCell>
              <TableCell className="tabular-nums">{l.fulfilled}</TableCell>
              <TableCell className="tabular-nums">{l.reserved || "—"}</TableCell>
              <TableCell className="tabular-nums">{l.remaining}</TableCell>
              {open && s.canOperate && (
                <TableCell>{l.variantId && l.remaining > 0 && (
                  <Input className="h-8 w-20" inputMode="numeric" placeholder={String(l.remaining)} aria-label={`${t("fulfillment.ship")} ${l.title}`}
                    value={qty[l.orderItemId] ?? ""} onChange={(e) => setQty((q) => ({ ...q, [l.orderItemId]: e.target.value.replace(/[^0-9]/g, "") }))} />
                )}</TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {open && s.canOperate && (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-3">
            <IdSelect id="ful-wh" label={t("fulfillment.warehouse")} value={warehouseId} onChange={setWarehouseId} noneLabel="—"
              options={operable.map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} />
            <TextField id="ful-carrier" label={t("fulfillment.trackingCompany")} value={carrier} onChange={(e) => setCarrier(e.target.value)} />
            <TextField id="ful-tracking" label={t("fulfillment.trackingNumber")} value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={!warehouseId || reserve.isPending} onClick={() => reserve.mutate()}>{t("fulfillment.reserve")}</Button>
            {s.lines.some((l) => l.reserved > 0) && <Button variant="ghost" disabled={release.isPending} onClick={() => release.mutate()}>{t("fulfillment.release")}</Button>}
            <Button disabled={!warehouseId || ship.isPending} onClick={() => ship.mutate()} data-testid="ship-order">
              {Object.values(qty).some((v) => v !== "") ? t("fulfillment.ship") : t("fulfillment.shipAll")}
            </Button>
          </div>
        </div>
      )}
      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">{t("fulfillment.shipments")}</p>
        {s.fulfillments.length === 0 ? <p className="text-sm text-muted-foreground">{t("fulfillment.none")}</p> : (
          <ul className="divide-y text-sm">
            {s.fulfillments.map((f) => (
              <li key={f.id} className="flex justify-between py-1.5">
                <span className="font-mono text-xs">{f.number} · {f.warehouseCode}</span>
                <span className="text-xs text-muted-foreground">{[f.trackingCompany, f.trackingNumber].filter(Boolean).join(" ")} · {formatDateTime(f.createdAt, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-xs text-muted-foreground">{t("fulfillment.note")}</p>
    </div>
  );
}
