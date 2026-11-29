"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { CustomerRow, Page } from "@/types/api";

import { formatMoney, StatusBadge } from "../hr/shared";
import { OrdersView } from "../sales/orders-view";
import { useStores } from "../stores/stores-view";

function CustomerDialog({ customer, open, onOpenChange }: { customer: CustomerRow | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [shown, setShown] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const marker = open ? (customer?.id ?? "new") : null;
  if (marker !== shown) {
    setShown(marker);
    setFullName(customer?.fullName ?? ""); setEmail(customer?.email ?? ""); setPhone(customer?.phone ?? ""); setNotes(customer?.notes ?? "");
  }
  const validEmail = !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const save = useMutation({
    mutationFn: () => {
      const body = { fullName, email: email || null, phone: phone || null, notes: notes || null };
      return customer ? api.put(`/api/v1/customers/${customer.id}`, { ...body, status: customer.status, version: customer.version })
        : api.post("/api/v1/customers", body);
    },
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("customers") }); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{customer ? t("customers.edit") : t("customers.add")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <TextField id="cu-name" label={t("members.fullName")} value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <TextField id="cu-email" type="email" label={t("common.email")} value={email} onChange={(e) => setEmail(e.target.value)} error={validEmail ? undefined : t("validation.email")} />
          <TextField id="cu-phone" label={t("common.phone")} value={phone} onChange={(e) => setPhone(e.target.value)} />
          <div><label htmlFor="cu-notes" className="text-sm font-medium">{t("customers.notes")}</label>
            <Textarea id="cu-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!fullName.trim() || !validEmail || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CustomerSheet({ customer, onClose, onEdit }: { customer: CustomerRow | null; onClose: () => void; onEdit: (c: CustomerRow) => void }) {
  const { t, locale } = useI18n();
  const { can, canAnyScope } = useSession();
  return (
    <Sheet open={!!customer} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
        {customer && (
          <>
            <SheetHeader>
              <SheetTitle>{customer.fullName}</SheetTitle>
              <SheetDescription>{customer.email ?? "—"} · {customer.phone ?? "—"}</SheetDescription>
            </SheetHeader>
            <div className="space-y-4 px-4 pb-6">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={customer.status === "REDACTED" ? "CANCELLED" : customer.status}>{t(`customers.statuses.${customer.status}`)}</StatusBadge>
                <Badge variant="outline">{t(`customers.sources.${customer.source}`)}</Badge>
                {can("customer:update") && customer.status !== "REDACTED" && (
                  <Button size="sm" variant="outline" onClick={() => onEdit(customer)}><Pencil className="size-4" />{t("common.edit")}</Button>
                )}
              </div>
              {customer.notes && <p className="whitespace-pre-wrap text-sm">{customer.notes}</p>}
              <div>
                <p className="mb-2 text-sm font-medium">{t("customers.stores")}</p>
                {customer.stores.length === 0 ? <p className="text-sm text-muted-foreground">—</p> : (
                  <ul className="divide-y text-sm">
                    {customer.stores.map((s) => (
                      <li key={s.storeId + s.externalId} className="flex justify-between py-2">
                        <span>{s.storeName}{s.redacted && <Badge variant="destructive" className="ml-2">{t("customers.statuses.REDACTED")}</Badge>}</span>
                        <span>{formatNumber(s.ordersCount, locale)} · {formatMoney(s.amountSpent, s.currency ?? "VND", locale)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {canAnyScope("order:read") && (
                <div>
                  <p className="mb-2 text-sm font-medium">{t("customers.orders")}</p>
                  <OrdersView customerId={customer.id} embedded />
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

const helper = columnHelper<CustomerRow>();

export function CustomersView() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const stores = useStores();
  const [q, setQ] = useState("");
  const [storeId, setStoreId] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "fullName", dir: "asc" });
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [dialog, setDialog] = useState(false);
  const [selected, setSelected] = useState<CustomerRow | null>(null);
  const query = useDebounce(q, 300);
  const filters = { q: query, storeId: storeId === "ALL" ? undefined : storeId, source: source === "ALL" ? undefined : source };
  const list = useQuery({
    queryKey: key("customers", { ...filters, page, sort }),
    queryFn: () => api.get<Page<CustomerRow>>("/api/v1/customers", { query: { ...filters, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("fullName", { header: t("members.fullName"), cell: (c) => <button type="button" className="font-medium hover:underline" onClick={() => setSelected(c.row.original)}>{c.getValue()}</button> }),
    helper.accessor("email", { header: t("common.email"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("phone", { header: t("common.phone"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("source", { header: t("customers.source"), cell: (c) => t(`customers.sources.${c.getValue()}`) }),
    helper.accessor("stores", { header: t("customers.stores"), cell: (c) => c.getValue().map((s) => s.storeName).join(", ") || "—" }),
    helper.accessor("totalOrders", { header: t("customers.totalOrders"), cell: (c) => formatNumber(c.getValue(), locale) }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue() === "REDACTED" ? "CANCELLED" : c.getValue()}>{t(`customers.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.display({
      id: "actions", header: t("common.actions"),
      cell: ({ row }) => can("customer:delete") && row.original.source === "INTERNAL" ? (
        <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
          title={t("common.delete")} description={t("customers.deleteConfirm", { name: row.original.fullName })}
          onConfirm={async () => {
            try { await api.delete(`/api/v1/customers/${row.original.id}`); await qc.invalidateQueries({ queryKey: key("customers") }); }
            catch (e) { toast.error(errorMessage(e, tDynamic)); }
          }} />
      ) : null,
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("customers.title")} description={t("customers.subtitle")} actions={<>
        {can("customer:export") && (
          <Button variant="outline" onClick={() => api.download("/api/v1/customers/export", filters, `customers-${new Date().toISOString().slice(0, 10)}.csv`).catch((e) => toast.error(errorMessage(e, tDynamic)))}>
            <Download className="size-4" />{t("common.export")}
          </Button>
        )}
        {can("customer:create") && <Button onClick={() => { setEditing(null); setDialog(true); }}><Plus className="size-4" />{t("customers.add")}</Button>}
      </>} />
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
          <Select value={source} onValueChange={(v) => { setSource(v); setPage(0); }}>
            <SelectTrigger className="sm:w-40" aria-label={t("customers.source")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              <SelectItem value="INTERNAL">{t("customers.sources.INTERNAL")}</SelectItem>
              <SelectItem value="SHOPIFY">{t("customers.sources.SHOPIFY")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : (
          <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={null}
            emptyText={t("customers.empty")} sortable={["fullName", "email"]} sort={sort} onSortChange={setSort} rowTestId="customer-row" />
        )}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <CustomerDialog customer={editing} open={dialog} onOpenChange={setDialog} />
      <CustomerSheet customer={selected} onClose={() => setSelected(null)} onEdit={(c) => { setSelected(null); setEditing(c); setDialog(true); }} />
    </div>
  );
}
