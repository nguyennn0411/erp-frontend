"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronsUpDown, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { VariantOption, Warehouse } from "@/types/api";

export function useWarehouses() {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  return useQuery({
    queryKey: key("warehouses"),
    queryFn: () => api.get<Warehouse[]>("/api/v1/warehouses"),
    enabled: canAnyScope("warehouse:read") || canAnyScope("inventory:read"),
  });
}

/** Searchable variant picker (SKU, product name, barcode) backed by /product-variants/lookup. */
export function VariantPicker({ value, onChange, id, disabled }: {
  value: VariantOption | null; onChange: (v: VariantOption) => void; id?: string; disabled?: boolean;
}) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const term = useDebounce(q, 250);
  const found = useQuery({
    queryKey: key("variant-lookup", term),
    queryFn: () => api.get<VariantOption[]>("/api/v1/product-variants/lookup", { query: { q: term } }),
    enabled: open,
  });
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" disabled={disabled} className="w-full justify-between font-normal" aria-label={t("catalog.pickVariant")}>
          <span className="truncate">{value ? value.label : t("catalog.pickVariant")}</span>
          <ChevronsUpDown className="size-4 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(28rem,90vw)] p-2" align="start">
        <Input autoFocus placeholder={t("catalog.searchVariant")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("catalog.searchVariant")} />
        <ul className="mt-2 max-h-64 overflow-y-auto text-sm" role="listbox">
          {(found.data ?? []).map((v) => (
            <li key={v.id}>
              <button type="button" role="option" aria-selected={value?.id === v.id} className="w-full rounded px-2 py-1.5 text-left hover:bg-muted"
                onClick={() => { onChange(v); setOpen(false); }}>
                <span className="block truncate">{v.productName}{v.title !== "Default" && <span className="text-muted-foreground"> / {v.title}</span>}</span>
                <span className="font-mono text-xs text-muted-foreground">{v.sku ?? "—"} · {v.unit}</span>
              </button>
            </li>
          ))}
          {found.data && found.data.length === 0 && <li className="px-2 py-1.5 text-muted-foreground">{t("catalog.noVariant")}</li>}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

export type LineDraft = { key: number; variant: VariantOption | null; quantity: string; price: string };

let lineSeq = 0;
export function newLine(): LineDraft {
  lineSeq += 1;
  return { key: lineSeq, variant: null, quantity: "", price: "" };
}

/** Editable list of (variant, quantity, optional price) lines used by stock documents, requests and purchase orders. */
export function LinesEditor({ lines, onChange, priceLabel, quantityLabel, allowNegative, priceHint }: {
  lines: LineDraft[]; onChange: (lines: LineDraft[]) => void; priceLabel?: string; quantityLabel: string; allowNegative?: boolean;
  priceHint?: string;
}) {
  const { t } = useI18n();
  const update = (k: number, patch: Partial<LineDraft>) => onChange(lines.map((l) => (l.key === k ? { ...l, ...patch } : l)));
  return (
    <div className="space-y-2" data-testid="lines-editor">
      {lines.map((l, i) => (
        <div key={l.key} className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1">
            {i === 0 && <p className="mb-1 text-xs font-medium">{t("stock.item")}</p>}
            <VariantPicker value={l.variant} onChange={(v) => update(l.key, { variant: v })} />
          </div>
          <div className="w-28">
            {i === 0 && <p className="mb-1 text-xs font-medium">{quantityLabel}</p>}
            <Input inputMode="numeric" aria-label={quantityLabel} value={l.quantity}
              onChange={(e) => update(l.key, { quantity: e.target.value.replace(allowNegative ? /[^0-9-]/g : /[^0-9]/g, "") })} />
          </div>
          {priceLabel && (
            <div className="w-36">
              {i === 0 && <p className="mb-1 text-xs font-medium">{priceLabel}</p>}
              <Input inputMode="decimal" aria-label={priceLabel} value={l.price} placeholder={priceHint ? "—" : undefined}
                onChange={(e) => update(l.key, { price: e.target.value.replace(/[^0-9.]/g, "") })} />
            </div>
          )}
          <Button type="button" variant="ghost" size="icon" aria-label={t("common.delete")} disabled={lines.length === 1}
            onClick={() => onChange(lines.filter((x) => x.key !== l.key))}><Trash2 className="size-4" /></Button>
        </div>
      ))}
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => onChange([...lines, newLine()])}><Plus className="size-4" />{t("documents.addLine")}</Button>
        {priceHint && <span className="text-xs text-muted-foreground">{priceHint}</span>}
      </div>
    </div>
  );
}

export function linesValid(lines: LineDraft[], opts: { allowNegative?: boolean; priceRequired?: boolean } = {}): boolean {
  const ids = new Set<string>();
  return lines.length > 0 && lines.every((l) => {
    if (!l.variant || ids.has(l.variant.id)) return false;
    ids.add(l.variant.id);
    const q = Number(l.quantity);
    if (!Number.isInteger(q) || q === 0 || (!opts.allowNegative && q < 0)) return false;
    if (opts.priceRequired && (l.price === "" || Number.isNaN(Number(l.price)))) return false;
    return l.price === "" || !Number.isNaN(Number(l.price));
  });
}

/** A fresh id per submitted form: retries of the same submit are deduplicated by the server. */
export function requestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

export function formatCost(value: number | null | undefined, currency: string, locale: string): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", { style: "currency", currency, maximumFractionDigits: 4 }).format(Number(value));
}
