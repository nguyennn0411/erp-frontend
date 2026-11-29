"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/providers/session-provider";
import type { AdminUser, Company, MyCompany, Page } from "@/types/api";

export const createCompanySchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,50}$/),
  name: z.string().trim().min(1).max(200),
  legalName: z.string().max(255).optional(),
  taxCode: z.string().max(50).optional(),
  baseCurrency: z.string().regex(/^[A-Za-z]{3}$/),
});

function CreateCompanyDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const queryClient = useQueryClient();
  const { switchCompany } = useSession();
  const form = useForm<z.infer<typeof createCompanySchema>>({
    resolver: zodResolver(createCompanySchema),
    defaultValues: { code: "", name: "", legalName: "", taxCode: "", baseCurrency: "VND" },
  });
  const save = useMutation({
    mutationFn: (v: z.infer<typeof createCompanySchema>) => api.post<Company>("/api/v1/companies", { ...v, timezone: "Asia/Ho_Chi_Minh", defaultLocale: "vi" }, { noCompany: true }),
    onSuccess: async (c) => {
      toast.success(t("common.created"));
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      onOpenChange(false);
      form.reset();
      switchCompany(c.id);
    },
    onError: (e) => { if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic)); },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("company.createTitle")}</DialogTitle>
          <DialogDescription>{t("company.createSubtitle")}</DialogDescription>
        </DialogHeader>
        <form id="create-company" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="c-code" label={t("common.code")} error={e.code && t("validation.code")} {...form.register("code")} />
            <TextField id="c-name" label={t("common.name")} error={e.name && t("validation.required")} {...form.register("name")} />
            <TextField id="c-legal" label={t("company.legalName")} {...form.register("legalName")} />
            <TextField id="c-tax" label={t("company.taxCode")} {...form.register("taxCode")} />
            <TextField id="c-cur" label={t("company.baseCurrency")} maxLength={3} error={e.baseCurrency && t("validation.currency")} {...form.register("baseCurrency")} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="create-company" disabled={save.isPending}>{t("common.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const companyHelper = columnHelper<MyCompany>();

export function PlatformCompaniesView() {
  const { t } = useI18n();
  const { companies, switchCompany, company } = useSession();
  const [open, setOpen] = useState(false);
  const columns = useMemo(() => companyHelper.columns([
    companyHelper.accessor("code", { header: t("common.code"), cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    companyHelper.accessor("name", { header: t("common.name") }),
    companyHelper.accessor("member", { header: t("admin.member"), cell: (c) => c.getValue() ? <Badge>{t("common.yes")}</Badge> : <Badge variant="outline">{t("admin.notMember")}</Badge> }),
    companyHelper.accessor("requireMfa", { header: t("company.requireMfa"), cell: (c) => (c.getValue() ? t("common.yes") : t("common.no")) }),
    companyHelper.display({ id: "open", header: "", cell: ({ row }) => (
      <Button size="sm" variant="outline" disabled={row.original.id === company?.id} onClick={() => switchCompany(row.original.id)}>{t("admin.open")}</Button>
    ) }),
  ]), [t, switchCompany, company?.id]);
  return (
    <div>
      <PageHeader title={t("admin.companiesTitle")} description={t("admin.companiesSubtitle")}
        actions={<Button onClick={() => setOpen(true)} data-testid="create-company"><Plus className="size-4" />{t("company.createTitle")}</Button>} />
      <Card className="gap-0 py-0">
        <DataTable columns={columns} data={companies} getRowId={(c) => c.id} emptyText={t("common.noData")} />
      </Card>
      <CreateCompanyDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

const userHelper = columnHelper<AdminUser>();

export function PlatformUsersView() {
  const { t, tDynamic, locale } = useI18n();
  const { user } = useSession();
  const queryClient = useQueryClient();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: ["platform", "users", query, page],
    queryFn: () => api.get<Page<AdminUser>>("/api/v1/admin/users", { query: { q: query, page, size: 20 }, noCompany: true }),
    placeholderData: keepPreviousData,
  });
  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast.success(t("common.saved"));
      await queryClient.invalidateQueries({ queryKey: ["platform", "users"] });
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };
  const columns = useMemo(() => userHelper.columns([
    userHelper.accessor("fullName", { header: t("members.fullName"), cell: ({ row }) => (
      <div><div className="font-medium">{row.original.fullName}</div><div className="text-xs text-muted-foreground">{row.original.email}</div></div>
    ) }),
    userHelper.accessor("status", { header: t("common.status"), cell: ({ row }) => (
      <div className="flex flex-wrap gap-1">
        <Badge variant={row.original.status === "ACTIVE" ? "default" : "destructive"}>{row.original.status === "ACTIVE" ? t("common.active") : t("common.disabled")}</Badge>
        {row.original.locked && <Badge variant="outline">{t("admin.locked")}</Badge>}
        {row.original.superAdmin && <Badge variant="secondary">{t("topbar.superAdmin")}</Badge>}
      </div>
    ) }),
    userHelper.accessor("mfaEnabled", { header: t("members.mfa"), cell: (c) => (c.getValue() ? t("common.yes") : t("common.no")) }),
    userHelper.accessor("lastLoginAt", { header: t("members.lastLogin"), cell: (c) => formatDateTime(c.getValue(), locale) }),
    userHelper.display({ id: "actions", header: "", cell: ({ row }) => {
      const u = row.original;
      if (u.id === user.id) return null;
      return (
        <div className="flex gap-1">
          {u.locked && <Button size="sm" variant="outline" onClick={() => void act(() => api.post(`/api/v1/admin/users/${u.id}/unlock`, undefined, { noCompany: true }))}>{t("admin.unlock")}</Button>}
          {u.status === "ACTIVE" ? (
            <ConfirmDialog trigger={<Button size="sm" variant="ghost" className="text-destructive">{t("admin.disable")}</Button>}
              title={t("admin.disable")} description={t("admin.disableConfirm", { email: u.email })}
              onConfirm={() => act(() => api.patch(`/api/v1/admin/users/${u.id}/status`, { status: "DISABLED" }, { noCompany: true }))} />
          ) : (
            <Button size="sm" variant="outline" onClick={() => void act(() => api.patch(`/api/v1/admin/users/${u.id}/status`, { status: "ACTIVE" }, { noCompany: true }))}>{t("admin.enable")}</Button>
          )}
        </div>
      );
    } }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [t, locale, user.id]);
  return (
    <div>
      <PageHeader title={t("admin.usersTitle")} description={t("admin.usersSubtitle")} />
      <Card className="gap-0 py-0">
        <div className="border-b p-3">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="max-w-xs" aria-label={t("common.search")} />
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(u) => u.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("common.noData")} />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
    </div>
  );
}
