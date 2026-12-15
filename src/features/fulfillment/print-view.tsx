"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";

import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { FulfillmentCard } from "@/types/api";

import { Address, Personalisation } from "./shared";

/**
 * Printable sheets, one order per page. Production: what to make (personalisation large and clear).
 * Packing: ship-to address, items to put in the box, buyer note.
 */
export function PrintView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const params = useSearchParams();
  const kind = params.get("kind") === "packing" ? "packing" : "production";
  const ids = (params.get("ids") ?? "").split(",").filter(Boolean);
  const q = useQuery({
    queryKey: key("fulfillment", "print", ids.join(",")),
    queryFn: () => api.get<FulfillmentCard[]>("/api/v1/fulfillment/print", { query: { orderIds: ids.join(",") } }),
    enabled: ids.length > 0,
  });
  useEffect(() => {
    if (q.data?.length) {
      const id = window.setTimeout(() => window.print(), 400);
      return () => window.clearTimeout(id);
    }
  }, [q.data]);
  if (q.error) return <ErrorState error={q.error} />;
  if (!q.data) return <TableSkeleton rows={6} />;
  return (
    <div className="print-sheets">
      <style>{"@media print { aside, header, nav, .no-print { display: none !important; } main { padding: 0 !important; } .sheet { break-after: page; } body { background: white; } }"}</style>
      <div className="no-print mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{q.data.length} · {kind === "production" ? t("print.production") : t("print.packing")}</p>
        <Button onClick={() => window.print()}><Printer className="size-4" />{t("print.print")}</Button>
      </div>
      {q.data.map((c) => (
        <section key={c.orderId} className="sheet mb-6 rounded border bg-white p-6 text-black" data-testid="print-sheet">
          <div className="mb-4 flex items-start justify-between border-b pb-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-gray-500">{kind === "production" ? t("print.production") : t("print.packing")}</p>
              <h2 className="text-2xl font-bold">{c.orderName}</h2>
              <p className="text-sm text-gray-600">{c.storeName} · {formatDateTime(c.placedAt, locale)}</p>
            </div>
            <div className="text-right text-sm">
              {c.dueAt && <p>{t("board.due")}: <b>{formatDate(c.dueAt, locale)}</b></p>}
              {c.assigneeName && <p>{t("board.assignee")}: {c.assigneeName}</p>}
              {c.shippingMethod && <p>{t("print.method")}: {c.shippingMethod}</p>}
            </div>
          </div>
          {kind === "packing" && (
            <div className="mb-4 text-base"><p className="mb-1 text-xs uppercase text-gray-500">{t("board.shipTo")}</p><Address address={c.shipping} /></div>
          )}
          <table className="w-full border-collapse text-sm">
            <thead><tr className="border-b text-left"><th className="w-12 py-1">{t("print.qty")}</th><th className="py-1">{t("stock.item")}</th>
              <th className="py-1">{t("print.personalisation")}</th></tr></thead>
            <tbody>
              {c.items.map((i) => (
                <tr key={i.itemId} className="border-b align-top">
                  <td className="py-2 text-lg font-bold">{i.quantity}</td>
                  <td className="py-2">{i.title}{i.variantTitle && <div className="text-gray-600">{i.variantTitle}</div>}{i.sku && <div className="font-mono text-xs text-gray-500">{i.sku}</div>}</td>
                  <td className="py-2"><Personalisation attributes={i.attributes} className={kind === "production" ? "grid grid-cols-[auto_1fr] gap-x-3 text-base" : undefined} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.note && <p className="mt-3 rounded border border-dashed p-2 text-sm"><b>{t("board.note")}:</b> {c.note}</p>}
          {c.internalNote && kind === "production" && <p className="mt-2 text-sm text-gray-700"><b>{t("board.internalNote")}:</b> {c.internalNote}</p>}
        </section>
      ))}
    </div>
  );
}
