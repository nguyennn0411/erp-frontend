"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import type { Locale } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Department, Employee, Member, Page, Position } from "@/types/api";

export const NONE = "__none__";

export function useDepartments() {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  return useQuery({
    queryKey: key("departments", "all"),
    queryFn: () => api.get<Department[]>("/api/v1/departments/all"),
    enabled: canAnyScope("department:read"),
  });
}

export function usePositions() {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  return useQuery({
    queryKey: key("positions", "options"),
    queryFn: () => api.get<Page<Position>>("/api/v1/positions", { query: { size: 100 } }),
    enabled: canAnyScope("position:read"),
  });
}

/** Employees the current user may see (department-scoped by the API). */
export function useEmployeeOptions(permission = "employee:read") {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  return useQuery({
    queryKey: key("employees", "options"),
    queryFn: () => api.get<Page<Employee>>("/api/v1/employees", { query: { size: 100, sort: "code" } }),
    enabled: canAnyScope(permission) || canAnyScope("employee:read"),
  });
}

export function useMemberOptions() {
  const key = useCompanyKey();
  const { can } = useSession();
  return useQuery({
    queryKey: key("members", "options"),
    queryFn: () => api.get<Page<Member>>("/api/v1/members", { query: { size: 100, status: "ACTIVE" } }),
    enabled: can("member:read"),
  });
}

/** Select bound to a nullable id; `NONE` represents "no value". */
export function IdSelect({ label, value, onChange, options, noneLabel, id, disabled }: {
  label: string; value: string | null | undefined; onChange: (v: string | null) => void;
  options: { id: string; label: string }[]; noneLabel?: string; id?: string; disabled?: boolean;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={disabled}>
        <SelectTrigger id={id} className="w-full" aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
          {options.map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function EnumSelect<T extends string>({ label, value, onChange, values, labelOf, id }: {
  label: string; value: T; onChange: (v: T) => void; values: readonly T[]; labelOf: (v: T) => string; id?: string;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="w-full" aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          {values.map((v) => <SelectItem key={v} value={v}>{labelOf(v)}</SelectItem>)}
        </SelectContent>
      </Select>
    </Field>
  );
}

const TONES: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  ACTIVE: "default", APPROVED: "default", PAID: "default", DONE: "default", PRESENT: "default", COMPLETED: "default",
  PENDING: "outline", SUBMITTED: "outline", IN_REVIEW: "outline", PROBATION: "outline", LATE: "outline", PLANNING: "outline",
  DRAFT: "secondary", TODO: "secondary", IN_PROGRESS: "secondary", ON_LEAVE: "secondary", ON_HOLD: "secondary", OPEN: "secondary",
  REJECTED: "destructive", CANCELLED: "destructive", TERMINATED: "destructive", ABSENT: "destructive", INACTIVE: "secondary",
};

export function StatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return <Badge variant={TONES[status] ?? "secondary"} data-status={status}>{children}</Badge>;
}

export function formatMoney(value: number | null | undefined, currency: string, locale: Locale): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-US", { style: "currency", currency, maximumFractionDigits: 2 })
    .format(Number(value));
}

export function formatTime(value: string | null | undefined, locale: Locale, timeZone?: string): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { timeStyle: "short", timeZone }).format(new Date(value));
}

export function minutesToHours(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined) return "—";
  return `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
}

/** yyyy-mm-dd of a Date in local time. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function monthRange(d = new Date()): { from: string; to: string } {
  return { from: isoDate(new Date(d.getFullYear(), d.getMonth(), 1)), to: isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
}

export function currentQuarter(d = new Date()): string {
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
}
