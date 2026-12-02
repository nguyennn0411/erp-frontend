"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldDescription, FieldGroup } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Branch, Page, Warehouse } from "@/types/api";

import { IdSelect, StatusBadge } from "../hr/shared";
import { useWarehouses } from "./shared";

function useBranchOptions() {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  return useQuery({
    queryKey: key("branches", "options"),
    queryFn: () => api.get<Page<Branch>>("/api/v1/branches", { query: { size: 100 } }),
    enabled: canAnyScope("branch:read"),
  });
}

function WarehouseDialog({ warehouse, open, onOpenChange }: { warehouse: Warehouse | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const branches = useBranchOptions();
  const [shown, setShown] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [branchId, setBranchId] = useState<string | null>(null);
  const [address, setAddress] = useState("");
  const [active, setActive] = useState(true);
  const [allowNegative, setAllowNegative] = useState(false);
  const marker = open ? (warehouse?.id ?? "new") : null;
  if (marker !== shown) {
    setShown(marker);
    setCode(warehouse?.code ?? ""); setName(warehouse?.name ?? ""); setBranchId(warehouse?.branchId ?? null);
    setAddress(warehouse?.address ?? ""); setActive(warehouse ? warehouse.status === "ACTIVE" : true);
    setAllowNegative(warehouse?.allowNegative ?? false);
  }
  const validCode = /^[A-Za-z0-9_-]+$/.test(code);
  const save = useMutation({
    mutationFn: () => {
      const body = { code, name, branchId, address: address || null, status: active ? "ACTIVE" : "INACTIVE", allowNegative };
      return warehouse ? api.put(`/api/v1/warehouses/${warehouse.id}`, { ...body, version: warehouse.version }) : api.post("/api/v1/warehouses", body);
    },
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("warehouses") }); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{warehouse ? t("warehouses.edit") : t("warehouses.add")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <TextField id="wh-code" label={t("common.code")} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
            error={code && !validCode ? t("validation.code") : undefined} />
          <TextField id="wh-name" label={t("common.name")} value={name} onChange={(e) => setName(e.target.value)} />
          <IdSelect id="wh-branch" label={t("warehouses.branch")} value={branchId} onChange={setBranchId} noneLabel={t("catalog.none")}
            options={(branches.data?.items ?? []).map((b) => ({ id: b.id, label: `${b.code} · ${b.name}` }))} />
          <TextField id="wh-address" label={t("common.address")} value={address} onChange={(e) => setAddress(e.target.value)} />
          <div className="flex items-center gap-2">
            <Switch id="wh-active" checked={active} onCheckedChange={setActive} />
            <Label htmlFor="wh-active">{t("common.active")}</Label>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <Switch id="wh-negative" checked={allowNegative} onCheckedChange={setAllowNegative} />
              <Label htmlFor="wh-negative">{t("warehouses.allowNegative")}</Label>
            </div>
            <FieldDescription>{t("warehouses.allowNegativeHint")}</FieldDescription>
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!validCode || !name.trim() || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function WarehousesView() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const list = useWarehouses();
  const branches = useBranchOptions();
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/warehouses/${id}`),
    onSuccess: () => { toast.success(t("common.deleted")); void qc.invalidateQueries({ queryKey: key("warehouses") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const branchName = (id: string | null) => branches.data?.items.find((b) => b.id === id)?.name ?? "—";
  return (
    <div>
      <PageHeader title={t("warehouses.title")} description={t("warehouses.subtitle")}
        actions={can("warehouse:create") && <Button data-testid="create-warehouse" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />{t("warehouses.add")}</Button>} />
      <Card className="gap-0 py-0">
        {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} />
          : list.data.length === 0 ? <EmptyState title={t("warehouses.empty")} /> : (
            <Table>
              <TableHeader><TableRow><TableHead>{t("common.code")}</TableHead><TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("warehouses.branch")}</TableHead><TableHead>{t("warehouses.allowNegative")}</TableHead>
                <TableHead>{t("common.status")}</TableHead><TableHead className="w-40" /></TableRow></TableHeader>
              <TableBody>
                {list.data.map((w) => (
                  <TableRow key={w.id} data-testid="warehouse-row">
                    <TableCell className="font-mono text-xs">{w.code}</TableCell>
                    <TableCell>{w.name}{w.address && <span className="block text-xs text-muted-foreground">{w.address}</span>}</TableCell>
                    <TableCell>{branchName(w.branchId)}</TableCell>
                    <TableCell>{w.allowNegative ? t("common.yes") : t("common.no")}</TableCell>
                    <TableCell><StatusBadge status={w.status}>{w.status === "ACTIVE" ? t("common.active") : t("common.inactive")}</StatusBadge></TableCell>
                    <TableCell className="text-right">
                      {w.canManage && <Button variant="ghost" size="sm" onClick={() => { setEditing(w); setOpen(true); }}>{t("common.edit")}</Button>}
                      {can("warehouse:delete") && (
                        <ConfirmDialog trigger={<Button variant="ghost" size="sm" className="text-destructive">{t("common.delete")}</Button>}
                          title={t("common.delete")} description={t("warehouses.deleteConfirm", { code: w.code })} onConfirm={() => remove.mutate(w.id)} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
      </Card>
      <WarehouseDialog warehouse={editing} open={open} onOpenChange={setOpen} />
    </div>
  );
}
