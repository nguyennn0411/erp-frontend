"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { TextField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Attribute, OrderFulfillment, ShippingAddress } from "@/types/api";

import { IdSelect, NONE } from "../hr/shared";
import { requestId, useWarehouses } from "../inventory/shared";

/** Personalisation entered by the buyer (line item properties), e.g. embroidered name. */
export function Personalisation({ attributes, className }: { attributes: Attribute[]; className?: string }) {
  if (!attributes.length) return null;
  return (
    <dl className={className ?? "mt-1 grid grid-cols-[auto_1fr] gap-x-2 text-xs"} data-testid="personalisation">
      {attributes.map((a, i) => (
        <div key={a.key + i} className="contents">
          <dt className="text-muted-foreground">{a.key}:</dt>
          <dd className="font-medium">{a.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function addressLines(a: ShippingAddress | null): string[] {
  if (!a) return [];
  return [
    a.name, a.company, a.address1, a.address2,
    [a.city, a.province, a.zip].filter(Boolean).join(", "),
    a.country, a.phone,
  ].filter((x): x is string => !!x && x.trim().length > 0);
}

export function Address({ address }: { address: ShippingAddress | null }) {
  const lines = addressLines(address);
  if (!lines.length) return <span className="text-muted-foreground">—</span>;
  return <address className="not-italic leading-snug">{lines.map((l, i) => <div key={i}>{l}</div>)}</address>;
}

/**
 * Records a shipment of every remaining unit (or the given line quantities) and lets the store notify the buyer.
 * "No stock" is the default: made-to-order goods are not kept in a warehouse.
 */
export function ShipDialog({ orderId, orderName, open, onOpenChange, lines, onShipped }: {
  orderId: string; orderName: string; open: boolean; onOpenChange: (o: boolean) => void;
  lines?: { orderItemId: string; quantity: number }[]; onShipped?: (s: OrderFulfillment) => void;
}) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { canAnyScope } = useSession();
  const warehouses = useWarehouses();
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [carrier, setCarrier] = useState("");
  const [tracking, setTracking] = useState("");
  const [url, setUrl] = useState("");
  const [notify, setNotify] = useState(true);
  const [rid, setRid] = useState(requestId());
  const validUrl = !url || /^https?:\/\/.+/.test(url);
  const ship = useMutation({
    mutationFn: () => api.post<OrderFulfillment>(`/api/v1/orders/${orderId}/fulfillment/ship`, {
      warehouseId, requestId: rid, trackingCompany: carrier || null, trackingNumber: tracking || null, trackingUrl: url || null,
      notifyCustomer: notify, lines: lines && lines.length ? lines : null,
    }),
    onSuccess: (s) => {
      toast.success(t("common.saved"));
      qc.setQueryData(key("orders", orderId, "fulfillment"), s);
      void qc.invalidateQueries({ queryKey: key("fulfillment") });
      void qc.invalidateQueries({ queryKey: key("inventory") });
      onShipped?.(s);
      onOpenChange(false);
      setTracking(""); setUrl(""); setRid(requestId());
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const operable = (warehouses.data ?? []).filter((w) => w.status === "ACTIVE" && w.canOperate);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("ship.title")} · {orderName}</DialogTitle>
          <DialogDescription>{t("ship.hint")}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {canAnyScope("inventory:create") && operable.length > 0 && (
            <IdSelect id="ship-wh" label={t("ship.warehouse")} value={warehouseId} onChange={setWarehouseId} noneLabel={t("ship.noStock")}
              options={operable.map((w) => ({ id: w.id, label: `${w.code} · ${w.name}` }))} />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField id="ship-carrier" label={t("ship.carrier")} placeholder="USPS, UPS, FedEx, DHL…" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
            <TextField id="ship-number" label={t("ship.trackingNumber")} value={tracking} onChange={(e) => setTracking(e.target.value)} />
          </div>
          <TextField id="ship-url" label={t("ship.trackingUrl")} value={url} onChange={(e) => setUrl(e.target.value)}
            error={validUrl ? undefined : "https://…"} />
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={notify} onCheckedChange={(v) => setNotify(!!v)} />{t("ship.notify")}</label>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!validUrl || ship.isPending} onClick={() => ship.mutate()} data-testid="confirm-ship">{t("ship.confirm")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export { NONE };
