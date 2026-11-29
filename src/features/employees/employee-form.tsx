"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { TextField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { Employee, EmployeeDetail, EmployeePrivate, EmployeeStatus, EmploymentType } from "@/types/api";

import { EnumSelect, IdSelect, useDepartments, useEmployeeOptions, useMemberOptions, usePositions } from "../hr/shared";

const STATUSES = ["PROBATION", "ACTIVE", "ON_LEAVE", "TERMINATED"] as const satisfies readonly EmployeeStatus[];
const TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"] as const satisfies readonly EmploymentType[];

export const employeeWorkSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{1,50}$/),
  fullName: z.string().trim().min(1).max(200),
  workEmail: z.email().max(320).optional().or(z.literal("")),
  workPhone: z.string().max(50).optional(),
  userId: z.string().nullable(),
  departmentId: z.string().nullable(),
  positionId: z.string().nullable(),
  managerId: z.string().nullable(),
  employmentType: z.enum(TYPES),
  status: z.enum(STATUSES),
  hireDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  terminationDate: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).optional(),
}).refine((v) => v.status !== "TERMINATED" || !!v.terminationDate, { path: ["terminationDate"], message: "required" });
export type WorkValues = z.infer<typeof employeeWorkSchema>;

export function EmployeeWorkDialog({ employee, open, onOpenChange }: { employee: Employee | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const departments = useDepartments();
  const positions = usePositions();
  const members = useMemberOptions();
  const employees = useEmployeeOptions();
  const form = useForm<WorkValues>({
    resolver: zodResolver(employeeWorkSchema),
    values: employee ? {
      code: employee.code, fullName: employee.fullName, workEmail: employee.workEmail ?? "", workPhone: employee.workPhone ?? "",
      userId: employee.userId, departmentId: employee.departmentId, positionId: employee.positionId, managerId: employee.managerId,
      employmentType: employee.employmentType, status: employee.status, hireDate: employee.hireDate, terminationDate: employee.terminationDate ?? "",
    } : {
      code: "", fullName: "", workEmail: "", workPhone: "", userId: null, departmentId: null, positionId: null, managerId: null,
      employmentType: "FULL_TIME", status: "PROBATION", hireDate: new Date().toISOString().slice(0, 10), terminationDate: "",
    },
  });
  const save = useMutation({
    mutationFn: (v: WorkValues) => {
      const work = { ...v, workEmail: v.workEmail || null, workPhone: v.workPhone || null, terminationDate: v.terminationDate || null };
      return employee
        ? api.put<EmployeeDetail>(`/api/v1/employees/${employee.id}`, { ...work, version: employee.version })
        : api.post<EmployeeDetail>("/api/v1/employees", { work });
    },
    onSuccess: () => {
      toast.success(employee ? t("common.saved") : t("common.created"));
      void qc.invalidateQueries({ queryKey: key("employees") });
      void qc.invalidateQueries({ queryKey: key("org-chart") });
      onOpenChange(false);
    },
    onError: (e) => { if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic)); },
  });
  const e = form.formState.errors;
  const set = <K extends keyof WorkValues>(k: K) => (v: WorkValues[K]) => form.setValue(k, v as never, { shouldDirty: true });
  const memberOptions = (members.data?.items ?? []).map((m) => ({ id: m.userId, label: `${m.fullName} (${m.email})` }));
  if (employee?.userId && !memberOptions.some((o) => o.id === employee.userId)) memberOptions.push({ id: employee.userId, label: employee.userId });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{employee ? t("employees.editWork") : t("employees.add")}</DialogTitle></DialogHeader>
        <form id="emp-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="max-h-[70vh] overflow-y-auto pr-1">
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            <TextField id="e-code" label={t("employees.code")} error={e.code && t("validation.code")} {...form.register("code")} />
            <TextField id="e-name" label={t("employees.fullName")} error={e.fullName && t("validation.required")} {...form.register("fullName")} />
            <TextField id="e-email" type="email" label={t("employees.workEmail")} error={e.workEmail && t("validation.email")} {...form.register("workEmail")} />
            <TextField id="e-phone" label={t("employees.workPhone")} {...form.register("workPhone")} />
            <IdSelect id="e-dept" label={t("employees.department")} noneLabel={t("org.none")} value={form.watch("departmentId")} onChange={set("departmentId")}
              options={(departments.data ?? []).map((d) => ({ id: d.id, label: `${d.code} · ${d.name}` }))} />
            <IdSelect id="e-pos" label={t("employees.position")} noneLabel={t("org.none")} value={form.watch("positionId")} onChange={set("positionId")}
              options={(positions.data?.items ?? []).map((p) => ({ id: p.id, label: p.name }))} />
            <IdSelect id="e-mgr" label={t("employees.manager")} noneLabel={t("org.none")} value={form.watch("managerId")} onChange={set("managerId")}
              options={(employees.data?.items ?? []).filter((x) => x.id !== employee?.id).map((x) => ({ id: x.id, label: `${x.code} · ${x.fullName}` }))} />
            <IdSelect id="e-user" label={t("employees.account")} noneLabel={t("employees.noAccount")} value={form.watch("userId")} onChange={set("userId")} options={memberOptions} />
            <EnumSelect id="e-type" label={t("employees.type")} value={form.watch("employmentType")} values={TYPES}
              labelOf={(v) => t(`employees.types.${v}`)} onChange={set("employmentType")} />
            <EnumSelect id="e-status" label={t("common.status")} value={form.watch("status")} values={STATUSES}
              labelOf={(v) => t(`employees.statuses.${v}`)} onChange={set("status")} />
            <TextField id="e-hire" type="date" label={t("employees.hireDate")} error={e.hireDate && t("validation.required")} {...form.register("hireDate")} />
            <TextField id="e-term" type="date" label={t("employees.terminationDate")} error={e.terminationDate && t("errors.TERMINATION_DATE_REQUIRED")} {...form.register("terminationDate")} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="emp-form" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const privateSchema = z.object({
  gender: z.enum(["MALE", "FEMALE", "OTHER", ""]),
  dateOfBirth: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  personalEmail: z.email().max(320).optional().or(z.literal("")),
  personalPhone: z.string().max(50),
  address: z.string().max(500),
  nationalId: z.string().regex(/^([0-9A-Za-z]{6,20})?$/),
  bankName: z.string().max(200),
  bankAccount: z.string().regex(/^([0-9]{4,30})?$/),
  emergencyContactName: z.string().max(200),
  emergencyContactPhone: z.string().max(50),
});
type PrivateValues = z.infer<typeof privateSchema>;

/** Edits the sensitive profile (HR with employee_private:update) or, with `selfContact`, the self-service subset. */
export function EmployeePrivateDialog({ detail, open, onOpenChange, selfContact }: {
  detail: EmployeeDetail; open: boolean; onOpenChange: (o: boolean) => void; selfContact?: boolean;
}) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const p: EmployeePrivate | null = detail.privateInfo;
  const form = useForm<PrivateValues>({
    resolver: zodResolver(privateSchema),
    values: {
      gender: p?.gender ?? "", dateOfBirth: p?.dateOfBirth ?? "", personalEmail: p?.personalEmail ?? "", personalPhone: p?.personalPhone ?? "",
      address: p?.address ?? "", nationalId: p?.nationalId ?? "", bankName: p?.bankName ?? "", bankAccount: p?.bankAccount ?? "",
      emergencyContactName: p?.emergencyContactName ?? "", emergencyContactPhone: p?.emergencyContactPhone ?? "",
    },
  });
  const blank = (s: string) => (s ? s : null);
  const save = useMutation({
    mutationFn: (v: PrivateValues) => selfContact
      ? api.put<EmployeeDetail>("/api/v1/me/employee/contact", {
          personalEmail: blank(v.personalEmail ?? ""), personalPhone: blank(v.personalPhone), address: blank(v.address),
          emergencyContactName: blank(v.emergencyContactName), emergencyContactPhone: blank(v.emergencyContactPhone), version: detail.employee.version,
        })
      : api.put<EmployeeDetail>(`/api/v1/employees/${detail.employee.id}/private`, {
          privateInfo: {
            gender: blank(v.gender), dateOfBirth: blank(v.dateOfBirth), personalEmail: blank(v.personalEmail ?? ""), personalPhone: blank(v.personalPhone),
            address: blank(v.address), nationalId: blank(v.nationalId), bankName: blank(v.bankName), bankAccount: blank(v.bankAccount),
            emergencyContactName: blank(v.emergencyContactName), emergencyContactPhone: blank(v.emergencyContactPhone),
          },
          version: detail.employee.version,
        }),
    onSuccess: () => {
      toast.success(t("common.saved"));
      void qc.invalidateQueries({ queryKey: key("employees") });
      void qc.invalidateQueries({ queryKey: key("me", "employee") });
      onOpenChange(false);
    },
    onError: (e) => { if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic)); },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{selfContact ? t("portal.editContact") : t("employees.editPrivate")}</DialogTitle></DialogHeader>
        <form id="priv-form" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="max-h-[70vh] overflow-y-auto pr-1">
          <FieldGroup className="grid gap-4 sm:grid-cols-2">
            {!selfContact && (
              <>
                <EnumSelect id="pv-gender" label={t("employees.gender")} value={form.watch("gender")} values={["", "MALE", "FEMALE", "OTHER"] as const}
                  labelOf={(v) => (v ? t(`employees.genders.${v}`) : "—")} onChange={(v) => form.setValue("gender", v)} />
                <TextField id="pv-dob" type="date" label={t("employees.dateOfBirth")} {...form.register("dateOfBirth")} />
                <TextField id="pv-nid" label={t("employees.nationalId")} hint={t("employees.encryptedHint")} error={e.nationalId && t("validation.required")} {...form.register("nationalId")} />
                <TextField id="pv-bank" label={t("employees.bankName")} {...form.register("bankName")} />
                <TextField id="pv-acc" label={t("employees.bankAccount")} error={e.bankAccount && t("validation.required")} {...form.register("bankAccount")} />
              </>
            )}
            <TextField id="pv-email" type="email" label={t("employees.personalEmail")} error={e.personalEmail && t("validation.email")} {...form.register("personalEmail")} />
            <TextField id="pv-phone" label={t("employees.personalPhone")} {...form.register("personalPhone")} />
            <TextField id="pv-addr" label={t("common.address")} {...form.register("address")} />
            <TextField id="pv-ename" label={t("employees.emergencyName")} {...form.register("emergencyContactName")} />
            <TextField id="pv-ephone" label={t("employees.emergencyPhone")} {...form.register("emergencyContactPhone")} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="priv-form" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
