"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Permission, Role } from "@/types/api";

const ACTIONS = ["read", "create", "update", "delete", "approve", "export", "manage"] as const;

export const roleSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_]{2,50}$/),
  name: z.string().trim().min(1).max(100),
  description: z.string().max(500).optional(),
});
type Values = z.infer<typeof roleSchema>;

/** Resource × action matrix built from the backend permission catalog (only existing permissions are selectable). */
export function PermissionMatrix({ catalog, value, onChange, disabled }: {
  catalog: Permission[]; value: Set<string>; onChange: (v: Set<string>) => void; disabled?: boolean;
}) {
  const { t, tDynamic } = useI18n();
  const resources = Array.from(new Set(catalog.map((p) => p.resource)));
  const toggle = (code: string, on: boolean) => {
    const next = new Set(value);
    if (on) next.add(code);
    else next.delete(code);
    onChange(next);
  };
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("roles.permissions")}</TableHead>
            {ACTIONS.map((a) => <TableHead key={a} className="text-center">{t(`roles.actions.${a}`)}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {resources.map((r) => (
            <TableRow key={r}>
              <TableCell className="font-medium">{tDynamic(`roles.resources.${r}`, r)}</TableCell>
              {ACTIONS.map((a) => {
                const code = `${r}:${a}`;
                const exists = catalog.some((p) => p.code === code);
                return (
                  <TableCell key={a} className="text-center">
                    {exists ? (
                      <Checkbox aria-label={code} checked={value.has(code)} disabled={disabled} onCheckedChange={(v) => toggle(code, v === true)} />
                    ) : <span className="text-muted-foreground/40">—</span>}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function RoleDialog({ role, catalog, open, onOpenChange }: { role: Role | null; catalog: Permission[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const queryClient = useQueryClient();
  const [perms, setPerms] = useState<Set<string>>(new Set());
  const [loadedFor, setLoadedFor] = useState<string | null | undefined>(undefined);
  const id = role?.id ?? null;
  if (open && loadedFor !== id) {
    setLoadedFor(id);
    setPerms(new Set(role?.permissions ?? []));
  }
  const form = useForm<Values>({
    resolver: zodResolver(roleSchema),
    values: { code: role?.code ?? "", name: role?.name ?? "", description: role?.description ?? "" },
  });
  const save = useMutation({
    mutationFn: (v: Values) => {
      const body = { ...v, permissions: Array.from(perms), version: role?.version };
      return role ? api.put<Role>(`/api/v1/roles/${role.id}`, body) : api.post<Role>("/api/v1/roles", body);
    },
    onSuccess: () => {
      toast.success(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: key("roles") });
      void queryClient.invalidateQueries({ queryKey: key("me") });
      setLoadedFor(undefined);
      onOpenChange(false);
    },
    onError: (e) => {
      if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic));
    },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) setLoadedFor(undefined); onOpenChange(o); }}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader><DialogTitle>{role ? t("roles.editTitle") : t("roles.createTitle")}</DialogTitle></DialogHeader>
        <form id="role-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <TextField id="r-code" label={t("common.code")} disabled={!!role} error={e.code && t("validation.code")} {...form.register("code")} />
            <TextField id="r-name" label={t("common.name")} error={e.name && t("validation.required")} {...form.register("name")} />
          </FieldGroup>
          <TextField id="r-desc" label={t("roles.description")} {...form.register("description")} />
          <PermissionMatrix catalog={catalog} value={perms} onChange={setPerms} />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="role-form" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RolesView() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const queryClient = useQueryClient();
  const roles = useQuery({ queryKey: key("roles"), queryFn: () => api.get<Role[]>("/api/v1/roles") });
  const catalog = useQuery({ queryKey: ["permissions"], queryFn: () => api.get<Permission[]>("/api/v1/permissions"), staleTime: Infinity });
  const [editing, setEditing] = useState<Role | null>(null);
  const [open, setOpen] = useState(false);
  const catalogList = useMemo(() => catalog.data ?? [], [catalog.data]);

  const remove = async (r: Role) => {
    try {
      await api.delete(`/api/v1/roles/${r.id}`);
      toast.success(t("common.deleted"));
      await queryClient.invalidateQueries({ queryKey: key("roles") });
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };

  return (
    <div>
      <PageHeader title={t("roles.title")} description={t("roles.subtitle")}
        actions={can("role:create") && <Button onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />{t("roles.add")}</Button>} />
      {roles.error ? <ErrorState error={roles.error} onRetry={() => roles.refetch()} /> : roles.isPending ? <TableSkeleton /> : roles.data.length === 0 ? (
        <EmptyState title={t("common.noData")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {roles.data.map((r) => (
            <Card key={r.id} data-testid="role-card">
              <CardHeader>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base">{r.name}</CardTitle>
                    <CardDescription className="font-mono text-xs">{r.code}</CardDescription>
                  </div>
                  <Badge variant={r.systemRole ? "secondary" : "outline"}>{r.systemRole ? t("roles.system") : t("roles.custom")}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                {r.description && <p className="text-muted-foreground">{r.description}</p>}
                <div className="flex gap-4 text-muted-foreground">
                  <span>{t("roles.permissions")}: <b className="text-foreground">{r.permissions.length}</b></span>
                  <span>{t("roles.members")}: <b className="text-foreground">{r.memberCount}</b></span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {r.permissions.slice(0, 8).map((p) => <Badge key={p} variant="outline" className="font-mono text-[10px]">{p}</Badge>)}
                  {r.permissions.length > 8 && <Badge variant="outline">+{r.permissions.length - 8}</Badge>}
                </div>
                {!r.editable ? (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><Lock className="size-3" />{t("roles.ownerLocked")}</p>
                ) : (
                  <div className="flex gap-2">
                    {can("role:update") && (
                      <Button size="sm" variant="outline" onClick={() => { setEditing(r); setOpen(true); }}><Pencil className="size-3.5" />{t("common.edit")}</Button>
                    )}
                    {can("role:delete") && !r.systemRole && (
                      <ConfirmDialog
                        trigger={<Button size="sm" variant="ghost"><Trash2 className="size-3.5 text-destructive" />{t("common.delete")}</Button>}
                        title={t("common.delete")} description={t("roles.deleteConfirm", { name: r.name })} onConfirm={() => remove(r)} />
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
      <RoleDialog role={editing} catalog={catalogList} open={open} onOpenChange={setOpen} />
    </div>
  );
}
