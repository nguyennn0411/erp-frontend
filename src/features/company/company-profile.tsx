"use client";

import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { api, ApiError } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Company } from "@/types/api";

const optional = (max: number) => z.string().max(max).optional().or(z.literal(""));

export const companySchema = z.object({
  name: z.string().trim().min(1).max(200),
  legalName: optional(255),
  taxCode: optional(50),
  email: z.email().max(320).optional().or(z.literal("")),
  phone: optional(50),
  website: optional(255),
  address: optional(500),
  baseCurrency: z.string().regex(/^[A-Za-z]{3}$/),
  timezone: z.string().min(1).max(64),
  defaultLocale: z.enum(["vi", "en"]),
  fiscalYearStartMonth: z.number().int().min(1).max(12),
  requireMfa: z.boolean(),
});
type Values = z.infer<typeof companySchema>;

const TIMEZONES = ["Asia/Ho_Chi_Minh", "Asia/Bangkok", "Asia/Singapore", "Asia/Tokyo", "Europe/London", "America/New_York", "UTC"];

function toValues(c: Company): Values {
  return {
    name: c.name, legalName: c.legalName ?? "", taxCode: c.taxCode ?? "", email: c.email ?? "", phone: c.phone ?? "",
    website: c.website ?? "", address: c.address ?? "", baseCurrency: c.baseCurrency, timezone: c.timezone,
    defaultLocale: c.defaultLocale, fiscalYearStartMonth: c.fiscalYearStartMonth, requireMfa: c.requireMfa,
  };
}

export function CompanyProfile() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const { can, refreshSession } = useSession();
  const queryClient = useQueryClient();
  const canEdit = can("company:update");
  const canManage = can("company:manage");

  const q = useQuery({ queryKey: key("company"), queryFn: () => api.get<Company>("/api/v1/companies/current") });
  const form = useForm<Values>({ resolver: zodResolver(companySchema) });

  useEffect(() => {
    if (q.data) form.reset(toValues(q.data));
  }, [q.data, form]);

  const save = useMutation({
    mutationFn: (v: Values) => api.put<Company>("/api/v1/companies/current", { ...v, version: q.data!.version }),
    onSuccess: async (c) => {
      queryClient.setQueryData(key("company"), c);
      toast.success(t("common.saved"));
      await refreshSession();
    },
    onError: async (e) => {
      if (e instanceof ApiError && e.code === "CONCURRENT_MODIFICATION") {
        toast.warning(t("company.conflict"));
        await q.refetch();
        return;
      }
      if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic));
    },
  });

  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-96" />;
  const e = form.formState.errors;
  const disabled = !canEdit || save.isPending;

  return (
    <div>
      <PageHeader title={t("company.profileTitle")} description={t("company.profileSubtitle")} />
      <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">{t("company.profileTitle")}</CardTitle></CardHeader>
          <CardContent>
            <FieldGroup>
              <TextField id="code" label={t("common.code")} value={q.data.code} disabled readOnly />
              <TextField id="name" label={t("common.name")} error={e.name && t("validation.required")} disabled={disabled} {...form.register("name")} />
              <TextField id="legalName" label={t("company.legalName")} disabled={disabled} {...form.register("legalName")} />
              <TextField id="taxCode" label={t("company.taxCode")} disabled={disabled} {...form.register("taxCode")} />
              <TextField id="email" type="email" label={t("common.email")} error={e.email && t("validation.email")} disabled={disabled} {...form.register("email")} />
              <TextField id="phone" label={t("common.phone")} disabled={disabled} {...form.register("phone")} />
              <TextField id="website" label={t("company.website")} disabled={disabled} {...form.register("website")} />
              <TextField id="address" label={t("common.address")} disabled={disabled} {...form.register("address")} />
            </FieldGroup>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-base">{t("company.timezone")} · {t("company.baseCurrency")}</CardTitle></CardHeader>
          <CardContent>
            <FieldGroup>
              <TextField id="baseCurrency" label={t("company.baseCurrency")} maxLength={3} className="uppercase"
                error={e.baseCurrency && t("validation.currency")} disabled={disabled} {...form.register("baseCurrency")} />
              <Controller control={form.control} name="timezone" render={({ field }) => (
                <Field>
                  <FieldLabel>{t("company.timezone")}</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Array.from(new Set([field.value, ...TIMEZONES])).filter(Boolean).map((tz) => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
              )} />
              <Controller control={form.control} name="defaultLocale" render={({ field }) => (
                <Field>
                  <FieldLabel>{t("company.defaultLocale")}</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="vi">Tiếng Việt</SelectItem>
                      <SelectItem value="en">English</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              )} />
              <Controller control={form.control} name="fiscalYearStartMonth" render={({ field }) => (
                <Field>
                  <FieldLabel>{t("company.fiscalYearStart")}</FieldLabel>
                  <Select value={String(field.value)} onValueChange={(v) => field.onChange(Number(v))} disabled={disabled}>
                    <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                        <SelectItem key={m} value={String(m)}>{t("company.month", { m })}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )} />
              <Controller control={form.control} name="requireMfa" render={({ field }) => (
                <Field orientation="horizontal">
                  <Switch id="requireMfa" checked={field.value} onCheckedChange={field.onChange} disabled={disabled || !canManage} />
                  <div>
                    <FieldLabel htmlFor="requireMfa">{t("company.requireMfa")}</FieldLabel>
                    <FieldDescription>{t("company.requireMfaHint")}</FieldDescription>
                  </div>
                </Field>
              )} />
            </FieldGroup>
          </CardContent>
        </Card>
        {canEdit && (
          <div className="lg:col-span-2">
            <Button type="submit" disabled={save.isPending || !form.formState.isDirty}>{t("common.save")}</Button>
          </div>
        )}
      </form>
    </div>
  );
}
