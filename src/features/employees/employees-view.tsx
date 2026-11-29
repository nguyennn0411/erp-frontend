"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Employee, EmployeeDetail, Page } from "@/types/api";

import { StatusBadge, useDepartments } from "../hr/shared";
import { EmployeePrivateDialog, EmployeeWorkDialog } from "./employee-form";

const helper = columnHelper<Employee>();
const ALL = "ALL";

export function EmployeesView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const { can, canAnyScope } = useSession();
  const departments = useDepartments();
  const [q, setQ] = useState("");
  const [departmentId, setDepartmentId] = useState(ALL);
  const [status, setStatus] = useState(ALL);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "code", dir: "asc" });
  const [open, setOpen] = useState(false);
  const query = useDebounce(q, 300);
  const filters = { q: query, departmentId: departmentId === ALL ? undefined : departmentId, status: status === ALL ? undefined : status };
  const list = useQuery({
    queryKey: key("employees", { ...filters, page, sort }),
    queryFn: () => api.get<Page<Employee>>("/api/v1/employees", { query: { ...filters, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("code", { header: t("employees.code"), cell: (c) => <Link className="font-mono text-xs underline-offset-2 hover:underline" href={`/hr/employees/${c.row.original.id}`}>{c.getValue()}</Link> }),
    helper.accessor("fullName", { header: t("employees.fullName"), cell: (c) => <Link className="font-medium hover:underline" href={`/hr/employees/${c.row.original.id}`}>{c.getValue()}</Link> }),
    helper.accessor("departmentName", { header: t("employees.department"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("positionName", { header: t("employees.position"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("employmentType", { header: t("employees.type"), cell: (c) => t(`employees.types.${c.getValue()}`) }),
    helper.accessor("hireDate", { header: t("employees.hireDate"), cell: (c) => formatDate(c.getValue(), locale) }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`employees.statuses.${c.getValue()}`)}</StatusBadge> }),
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("employees.title")} description={t("employees.subtitle")} actions={<>
        {canAnyScope("employee:export") && (
          <Button variant="outline" onClick={() => api.download("/api/v1/employees/export", filters, `employees-${new Date().toISOString().slice(0, 10)}.csv`)}>
            <Download className="size-4" />{t("common.export")}
          </Button>
        )}
        {canAnyScope("employee:create") && <Button onClick={() => setOpen(true)}><Plus className="size-4" />{t("employees.add")}</Button>}
      </>} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={departmentId} onValueChange={(v) => { setDepartmentId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-52" aria-label={t("employees.department")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("common.all")}</SelectItem>
              {(departments.data ?? []).map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="sm:w-44" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>{t("common.all")}</SelectItem>
              {(["PROBATION", "ACTIVE", "ON_LEAVE", "TERMINATED"] as const).map((s) => <SelectItem key={s} value={s}>{t(`employees.statuses.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(e) => e.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("employees.empty")} sortable={["code", "fullName", "hireDate", "status"]} sort={sort}
          onSortChange={setSort} rowTestId="employee-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      {can("employee:create") || canAnyScope("employee:create") ? <EmployeeWorkDialog employee={null} open={open} onOpenChange={setOpen} /> : null}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-1.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="col-span-2 break-words">{value ?? "—"}</span>
    </div>
  );
}

/** Profile card shared by the HR detail page and the self-service portal. */
export function EmployeeProfile({ detail, actions }: { detail: EmployeeDetail; actions?: React.ReactNode }) {
  const { t, locale } = useI18n();
  const e = detail.employee;
  const p = detail.privateInfo;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="flex-row items-center justify-between"><CardTitle>{t("employees.work")}</CardTitle>{actions}</CardHeader>
        <CardContent>
          <InfoRow label={t("employees.code")} value={<span className="font-mono">{e.code}</span>} />
          <InfoRow label={t("employees.fullName")} value={e.fullName} />
          <InfoRow label={t("employees.workEmail")} value={e.workEmail} />
          <InfoRow label={t("employees.workPhone")} value={e.workPhone} />
          <InfoRow label={t("employees.department")} value={e.departmentName} />
          <InfoRow label={t("employees.position")} value={e.positionName} />
          <InfoRow label={t("employees.manager")} value={e.managerName} />
          <InfoRow label={t("employees.type")} value={t(`employees.types.${e.employmentType}`)} />
          <InfoRow label={t("common.status")} value={<StatusBadge status={e.status}>{t(`employees.statuses.${e.status}`)}</StatusBadge>} />
          <InfoRow label={t("employees.hireDate")} value={formatDate(e.hireDate, locale)} />
          {e.terminationDate && <InfoRow label={t("employees.terminationDate")} value={formatDate(e.terminationDate, locale)} />}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="flex items-center gap-2"><Lock className="size-4" />{t("employees.private")}</CardTitle></CardHeader>
        <CardContent data-testid="private-info">
          {!p ? <p className="text-sm text-muted-foreground">{t("employees.privateHidden")}</p> : (
            <>
              <InfoRow label={t("employees.gender")} value={p.gender ? t(`employees.genders.${p.gender}`) : null} />
              <InfoRow label={t("employees.dateOfBirth")} value={p.dateOfBirth ? formatDate(p.dateOfBirth, locale) : null} />
              <InfoRow label={t("employees.nationalId")} value={p.nationalId} />
              <InfoRow label={t("employees.bankName")} value={p.bankName} />
              <InfoRow label={t("employees.bankAccount")} value={p.bankAccount} />
              <InfoRow label={t("employees.personalEmail")} value={p.personalEmail} />
              <InfoRow label={t("employees.personalPhone")} value={p.personalPhone} />
              <InfoRow label={t("common.address")} value={p.address} />
              <InfoRow label={t("employees.emergencyName")} value={p.emergencyContactName} />
              <InfoRow label={t("employees.emergencyPhone")} value={p.emergencyContactPhone} />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function EmployeeDetailView({ id }: { id: string }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const router = useRouter();
  const qc = useQueryClient();
  const { canAnyScope } = useSession();
  const [workOpen, setWorkOpen] = useState(false);
  const [privOpen, setPrivOpen] = useState(false);
  const detail = useQuery({ queryKey: key("employees", "detail", id), queryFn: () => api.get<EmployeeDetail>(`/api/v1/employees/${id}`) });
  if (detail.isPending) return <TableSkeleton />;
  if (detail.error) return <ErrorState error={detail.error} onRetry={() => detail.refetch()} />;
  const d = detail.data;
  const remove = async () => {
    try {
      await api.delete(`/api/v1/employees/${id}`);
      toast.success(t("common.deleted"));
      await qc.invalidateQueries({ queryKey: key("employees") });
      router.push("/hr/employees");
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };
  return (
    <div>
      <PageHeader title={d.employee.fullName} description={`${d.employee.code} · ${d.employee.departmentName ?? ""}`} actions={<>
        {d.canEdit && <Button variant="outline" onClick={() => setWorkOpen(true)}><Pencil className="size-4" />{t("employees.editWork")}</Button>}
        {d.privateAccess === "WRITE" && <Button variant="outline" onClick={() => setPrivOpen(true)}><Lock className="size-4" />{t("employees.editPrivate")}</Button>}
        {canAnyScope("employee:delete") && (
          <ConfirmDialog trigger={<Button variant="outline"><Trash2 className="size-4 text-destructive" />{t("common.delete")}</Button>}
            title={t("common.delete")} description={t("employees.deleteConfirm", { name: d.employee.fullName })} onConfirm={remove} />
        )}
      </>} />
      <EmployeeProfile detail={d} />
      <EmployeeWorkDialog employee={d.employee} open={workOpen} onOpenChange={(o) => { setWorkOpen(o); if (!o) void detail.refetch(); }} />
      <EmployeePrivateDialog detail={d} open={privOpen} onOpenChange={(o) => { setPrivOpen(o); if (!o) void detail.refetch(); }} />
    </div>
  );
}
