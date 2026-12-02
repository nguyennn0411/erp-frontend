"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Tags } from "lucide-react";
import { toast } from "sonner";

import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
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
import { formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Brand, Category, Page, ProductDetail, ProductRow } from "@/types/api";

import { EnumSelect, formatMoney, IdSelect, StatusBadge } from "../hr/shared";
import { useStores } from "../stores/stores-view";

const STATUSES = ["ACTIVE", "DRAFT", "ARCHIVED"] as const;

function useCategories() {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("products", "categories"), queryFn: () => api.get<Category[]>("/api/v1/product-categories") });
}

function useBrands() {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("products", "brands"), queryFn: () => api.get<Brand[]>("/api/v1/product-brands") });
}

/** Category names with their parent path ("Áo / Áo thun") for selects. */
function categoryOptions(list: Category[] | undefined) {
  const byId = new Map((list ?? []).map((c) => [c.id, c]));
  const path = (c: Category): string => {
    const parts = [c.name];
    let p = c.parentId ? byId.get(c.parentId) : undefined;
    for (let i = 0; p && i < 10; i++) { parts.unshift(p.name); p = p.parentId ? byId.get(p.parentId) : undefined; }
    return parts.join(" / ");
  };
  return (list ?? []).map((c) => ({ id: c.id, label: path(c) })).sort((a, b) => a.label.localeCompare(b.label));
}

type VariantDraft = { key: number; sku: string; title: string; unit: string };
let seq = 0;

function NewProductDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const categories = useCategories();
  const brands = useBrands();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [variants, setVariants] = useState<VariantDraft[]>([{ key: ++seq, sku: "", title: "", unit: "pcs" }]);
  const skus = variants.map((v) => v.sku.trim().toLowerCase()).filter(Boolean);
  const valid = name.trim().length > 0 && new Set(skus).size === skus.length;
  const create = useMutation({
    mutationFn: () => api.post<ProductDetail>("/api/v1/products", { name, description: description || null, categoryId, brandId, status: "ACTIVE",
      variants: variants.map((v) => ({ sku: v.sku || null, title: v.title || null, unit: v.unit || null })) }),
    onSuccess: (d) => {
      toast.success(t("common.created")); void qc.invalidateQueries({ queryKey: key("products") }); onOpenChange(false);
      setName(""); setDescription(""); setVariants([{ key: ++seq, sku: "", title: "", unit: "pcs" }]); onCreated(d.id);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const set = (k: number, patch: Partial<VariantDraft>) => setVariants((vs) => vs.map((v) => (v.key === k ? { ...v, ...patch } : v)));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("catalog.newProduct")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <TextField id="np-name" label={t("common.name")} value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <IdSelect id="np-cat" label={t("catalog.category")} value={categoryId} onChange={setCategoryId} noneLabel={t("catalog.none")} options={categoryOptions(categories.data)} />
            <IdSelect id="np-brand" label={t("catalog.brand")} value={brandId} onChange={setBrandId} noneLabel={t("catalog.none")}
              options={(brands.data ?? []).map((b) => ({ id: b.id, label: b.name }))} />
          </div>
          <div><label htmlFor="np-desc" className="text-sm font-medium">{t("catalog.description")}</label>
            <Textarea id="np-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("products.variants")}</p>
            {variants.map((v) => (
              <div key={v.key} className="grid grid-cols-[1fr_1fr_6rem_auto] gap-2">
                <Input aria-label="SKU" placeholder="SKU" value={v.sku} onChange={(e) => set(v.key, { sku: e.target.value })} />
                <Input aria-label={t("catalog.variantTitle")} placeholder={t("catalog.variantTitle")} value={v.title} onChange={(e) => set(v.key, { title: e.target.value })} />
                <Input aria-label={t("catalog.unit")} placeholder={t("catalog.unit")} value={v.unit} onChange={(e) => set(v.key, { unit: e.target.value })} />
                <Button variant="ghost" size="sm" disabled={variants.length === 1} onClick={() => setVariants((vs) => vs.filter((x) => x.key !== v.key))}>{t("common.delete")}</Button>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={() => setVariants((vs) => [...vs, { key: ++seq, sku: "", title: "", unit: "pcs" }])}><Plus className="size-4" />{t("catalog.addVariant")}</Button>
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!valid || create.isPending} onClick={() => create.mutate()} data-testid="save-product">{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CatalogDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const categories = useCategories();
  const brands = useBrands();
  const [catName, setCatName] = useState("");
  const [parentId, setParentId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState("");
  const onError = (e: unknown) => toast.error(errorMessage(e, tDynamic));
  const refresh = () => void qc.invalidateQueries({ queryKey: key("products") });
  const addCat = useMutation({ mutationFn: () => api.post("/api/v1/product-categories", { name: catName, parentId }), onSuccess: () => { setCatName(""); refresh(); }, onError });
  const addBrand = useMutation({ mutationFn: () => api.post("/api/v1/product-brands", { name: brandName }), onSuccess: () => { setBrandName(""); refresh(); }, onError });
  const delCat = useMutation({ mutationFn: (id: string) => api.delete(`/api/v1/product-categories/${id}`), onSuccess: refresh, onError });
  const delBrand = useMutation({ mutationFn: (id: string) => api.delete(`/api/v1/product-brands/${id}`), onSuccess: refresh, onError });
  const opts = categoryOptions(categories.data);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{t("catalog.manage")}</DialogTitle></DialogHeader>
        <div className="grid gap-6 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("catalog.categories")}</p>
            <ul className="max-h-60 divide-y overflow-y-auto text-sm">
              {opts.map((c) => (
                <li key={c.id} className="flex items-center justify-between py-1">
                  <span>{c.label}</span>
                  {can("product:delete") && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => delCat.mutate(c.id)}>{t("common.delete")}</Button>}
                </li>
              ))}
            </ul>
            {can("product:create") && (
              <div className="space-y-2">
                <Input aria-label={t("catalog.addCategory")} placeholder={t("catalog.addCategory")} value={catName} onChange={(e) => setCatName(e.target.value)} />
                <IdSelect id="cat-parent" label={t("catalog.parent")} value={parentId} onChange={setParentId} noneLabel={t("catalog.none")} options={opts} />
                <Button size="sm" disabled={!catName.trim() || addCat.isPending} onClick={() => addCat.mutate()}>{t("catalog.addCategory")}</Button>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("catalog.brands")}</p>
            <ul className="max-h-60 divide-y overflow-y-auto text-sm">
              {(brands.data ?? []).map((b) => (
                <li key={b.id} className="flex items-center justify-between py-1">
                  <span>{b.name}</span>
                  {can("product:delete") && <Button variant="ghost" size="sm" className="text-destructive" onClick={() => delBrand.mutate(b.id)}>{t("common.delete")}</Button>}
                </li>
              ))}
            </ul>
            {can("product:create") && (
              <div className="flex gap-2">
                <Input aria-label={t("catalog.addBrand")} placeholder={t("catalog.addBrand")} value={brandName} onChange={(e) => setBrandName(e.target.value)} />
                <Button size="sm" disabled={!brandName.trim() || addBrand.isPending} onClick={() => addBrand.mutate()}>{t("common.create")}</Button>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VariantRow({ productId, v, editable }: { productId: string; v: ProductDetail["variants"][number]; editable: boolean }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [sku, setSku] = useState(v.sku ?? "");
  const [title, setTitle] = useState(v.title);
  const [barcode, setBarcode] = useState(v.barcode ?? "");
  const [unit, setUnit] = useState(v.unit);
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/products/${productId}/variants/${v.id}`, { sku: sku || null, title, barcode: barcode || null, unit, version: v.version }),
    onSuccess: () => { toast.success(t("common.saved")); setEditing(false); void qc.invalidateQueries({ queryKey: key("products") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm">
        <span><span className="font-mono text-xs">{v.sku ?? "—"}</span> · {v.title} · <span className="text-muted-foreground">{v.unit}{v.barcode && ` · ${v.barcode}`}</span></span>
        {editable && <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>{t("common.edit")}</Button>}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-2 rounded-md border p-2 sm:grid-cols-5">
      <Input aria-label="SKU" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="SKU" />
      <Input aria-label={t("catalog.variantTitle")} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Input aria-label={t("catalog.barcode")} value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder={t("catalog.barcode")} />
      <Input aria-label={t("catalog.unit")} value={unit} onChange={(e) => setUnit(e.target.value)} />
      <div className="flex gap-1">
        <Button size="sm" disabled={save.isPending || !unit.trim()} onClick={() => save.mutate()}>{t("common.save")}</Button>
        <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>{t("common.cancel")}</Button>
      </div>
    </div>
  );
}

function ProductSheet({ productId, onClose }: { productId: string | null; onClose: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const categories = useCategories();
  const brands = useBrands();
  const detail = useQuery({ queryKey: key("products", productId, "detail"), queryFn: () => api.get<ProductDetail>(`/api/v1/products/${productId}`), enabled: !!productId });
  const d = detail.data;
  const [shown, setShown] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState<ProductDetail["status"]>("ACTIVE");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [brandId, setBrandId] = useState<string | null>(null);
  const [newSku, setNewSku] = useState("");
  const [newTitle, setNewTitle] = useState("");
  if (d && shown !== d.version) {
    setShown(d.version);
    setName(d.name); setStatus(d.status); setCategoryId(d.categoryId); setBrandId(d.brandId);
  }
  const refresh = () => void qc.invalidateQueries({ queryKey: key("products") });
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/products/${productId}`, { name, description: d!.description, vendor: d!.vendor, productType: d!.productType, status,
      categoryId, brandId, version: d!.version }),
    onSuccess: () => { toast.success(t("common.saved")); refresh(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const addVariant = useMutation({
    mutationFn: () => api.post(`/api/v1/products/${productId}/variants`, { sku: newSku || null, title: newTitle || null }),
    onSuccess: () => { setNewSku(""); setNewTitle(""); refresh(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const editable = can("product:update");
  return (
    <Sheet open={!!productId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>{d?.name ?? t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{d.brandName ?? d.vendor ?? "—"} · {d.categoryName ?? d.productType ?? "—"} · {t(`products.sources.${d.source}`)}</SheetDescription>}
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={4} /> : detail.error ? <ErrorState error={detail.error} /> : d && (
            <>
              {editable && (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
                    <TextField id="pr-name" label={t("products.edit")} value={name} onChange={(e) => setName(e.target.value)} />
                    <EnumSelect id="pr-status" label={t("common.status")} value={status} values={STATUSES} labelOf={(v) => t(`products.statuses.${v}`)} onChange={setStatus} />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <IdSelect id="pr-cat" label={t("catalog.category")} value={categoryId} onChange={setCategoryId} noneLabel={t("catalog.none")} options={categoryOptions(categories.data)} />
                    <IdSelect id="pr-brand" label={t("catalog.brand")} value={brandId} onChange={setBrandId} noneLabel={t("catalog.none")}
                      options={(brands.data ?? []).map((b) => ({ id: b.id, label: b.name }))} />
                  </div>
                  <Button disabled={!name.trim() || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
                  {d.source === "SHOPIFY" && <p className="text-xs text-muted-foreground">{t("catalog.shopifyNote")}</p>}
                </div>
              )}
              <div className="space-y-2">
                <p className="text-sm font-medium">{t("products.variants")}</p>
                {d.variants.map((v) => <VariantRow key={v.id + v.version} productId={d.id} v={v} editable={editable} />)}
                {editable && (
                  <div className="flex flex-wrap gap-2">
                    <Input className="w-36" aria-label="SKU" placeholder="SKU" value={newSku} onChange={(e) => setNewSku(e.target.value)} />
                    <Input className="w-44" aria-label={t("catalog.variantTitle")} placeholder={t("catalog.variantTitle")} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
                    <Button variant="outline" disabled={addVariant.isPending} onClick={() => addVariant.mutate()}><Plus className="size-4" />{t("catalog.addVariant")}</Button>
                  </div>
                )}
              </div>
              {d.listings.length > 0 && (
                <div>
                  <p className="mb-2 text-sm font-medium">{t("products.listings")}</p>
                  <Table>
                    <TableHeader><TableRow><TableHead>SKU</TableHead><TableHead>{t("orders.store")}</TableHead>
                      <TableHead>{t("products.price")}</TableHead><TableHead>{t("products.inventory")}</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {d.variants.flatMap((v) => v.listings.map((l, i) => (
                        <TableRow key={v.id + l.storeId + i} className={l.deleted ? "opacity-50" : ""}>
                          <TableCell className="font-mono text-xs">{v.sku ?? v.title}</TableCell>
                          <TableCell>{l.storeName}{l.deleted && <Badge variant="outline" className="ml-1">{t("products.deleted")}</Badge>}</TableCell>
                          <TableCell>{formatMoney(l.price, l.currency ?? "VND", locale)}</TableCell>
                          <TableCell>{l.inventoryQuantity != null ? formatNumber(l.inventoryQuantity, locale) : "—"}</TableCell>
                        </TableRow>
                      )))}
                    </TableBody>
                  </Table>
                  <ul className="mt-2 divide-y text-xs text-muted-foreground">
                    {d.listings.map((l) => (
                      <li key={l.storeId + l.externalId} className="flex justify-between py-1">
                        <span>{l.storeName} · {l.title}</span><span>{l.status} · {l.externalUpdatedAt ? formatDateTime(l.externalUpdatedAt, locale) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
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
  const { can } = useSession();
  const stores = useStores();
  const categories = useCategories();
  const brands = useBrands();
  const [q, setQ] = useState("");
  const [storeId, setStoreId] = useState("ALL");
  const [categoryId, setCategoryId] = useState("ALL");
  const [brandId, setBrandId] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "name", dir: "asc" });
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [catalog, setCatalog] = useState(false);
  const query = useDebounce(q, 300);
  const filters = { q: query, storeId: storeId === "ALL" ? undefined : storeId, categoryId: categoryId === "ALL" ? undefined : categoryId,
    brandId: brandId === "ALL" ? undefined : brandId };
  const list = useQuery({
    queryKey: key("products", { filters, page, sort }),
    queryFn: () => api.get<Page<ProductRow>>("/api/v1/products", { query: { ...filters, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("name", { header: t("common.name"), cell: (c) => <button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(c.row.original.id)}>{c.getValue()}</button> }),
    helper.accessor("skus", { header: t("products.skus"), cell: (c) => <span className="font-mono text-xs">{c.getValue().join(", ") || "—"}</span> }),
    helper.accessor("categoryName", { header: t("catalog.category"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("brandName", { header: t("catalog.brand"), cell: (c) => c.getValue() ?? c.row.original.vendor ?? "—" }),
    helper.accessor("variantCount", { header: t("products.variants") }),
    helper.accessor("storeCount", { header: t("products.stores") }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue() === "ARCHIVED" ? "INACTIVE" : c.getValue()}>{t(`products.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("updatedAt", { header: t("common.updatedAt"), cell: (c) => formatDateTime(c.getValue(), locale) }),
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("products.title")} description={t("products.subtitle")} actions={
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setCatalog(true)}><Tags className="size-4" />{t("catalog.manage")}</Button>
          {can("product:create") && <Button data-testid="create-product" onClick={() => setCreating(true)}><Plus className="size-4" />{t("catalog.newProduct")}</Button>}
        </div>
      } />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:flex-wrap">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={categoryId} onValueChange={(v) => { setCategoryId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-52" aria-label={t("catalog.category")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("catalog.allCategories")}</SelectItem>
              {categoryOptions(categories.data).map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={brandId} onValueChange={(v) => { setBrandId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-44" aria-label={t("catalog.brand")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("catalog.allBrands")}</SelectItem>
              {(brands.data ?? []).map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={storeId} onValueChange={(v) => { setStoreId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("orders.store")}><SelectValue /></SelectTrigger>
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
      <NewProductDialog open={creating} onOpenChange={setCreating} onCreated={setOpen} />
      <CatalogDialog open={catalog} onOpenChange={setCatalog} />
    </div>
  );
}

