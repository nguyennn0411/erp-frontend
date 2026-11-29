"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QRCode from "qrcode";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldGroup } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useSession } from "@/providers/session-provider";
import type { Account } from "@/types/api";

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128).regex(/[A-Za-z]/).regex(/\d/),
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "mismatch" });

function PasswordCard({ onChanged }: { onChanged: () => Promise<void> }) {
  const { t, tDynamic } = useI18n();
  const form = useForm<z.infer<typeof passwordSchema>>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });
  const save = useMutation({
    mutationFn: (v: z.infer<typeof passwordSchema>) =>
      api.post("/api/v1/account/password", { currentPassword: v.currentPassword, newPassword: v.newPassword }, { noCompany: true }),
    onSuccess: async () => {
      toast.success(t("account.passwordChanged"));
      form.reset();
      await onChanged();
    },
    onError: (e) => {
      if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic));
    },
  });
  const e = form.formState.errors;
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{t("account.changePassword")}</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="currentPassword" type="password" autoComplete="current-password" label={t("account.currentPassword")}
              error={e.currentPassword && t("validation.required")} {...form.register("currentPassword")} />
            <TextField id="newPassword" type="password" autoComplete="new-password" label={t("account.newPassword")} hint={t("account.passwordHint")}
              error={e.newPassword && t("account.passwordHint")} {...form.register("newPassword")} />
            <TextField id="confirmPassword" type="password" autoComplete="new-password" label={t("account.confirmPassword")}
              error={e.confirmPassword && t("account.passwordMismatch")} {...form.register("confirmPassword")} />
            <Button type="submit" disabled={save.isPending} className="self-start">{t("account.changePassword")}</Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function RecoveryCodes({ codes }: { codes: string[] }) {
  const { t } = useI18n();
  return (
    <div className="rounded-md border border-amber-500/40 bg-amber-500/5 p-4" data-testid="recovery-codes">
      <p className="mb-2 flex items-center gap-2 font-medium"><AlertTriangle className="size-4 text-amber-600" />{t("account.recoveryTitle")}</p>
      <p className="mb-3 text-sm text-muted-foreground">{t("account.recoveryHint")}</p>
      <div className="grid grid-cols-2 gap-1 font-mono text-sm">{codes.map((c) => <span key={c}>{c}</span>)}</div>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => { void navigator.clipboard.writeText(codes.join("\n")); toast.success(t("common.copied")); }}>
        {t("common.copy")}
      </Button>
    </div>
  );
}

const codeSchema = z.object({ code: z.string().regex(/^\d{6}$/) });
const passwordCodeSchema = z.object({ password: z.string().min(1), code: z.string().regex(/^\d{6}$/) });

function MfaCard({ account, onChanged }: { account: Account; onChanged: () => Promise<void> }) {
  const { t, tDynamic } = useI18n();
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const enableForm = useForm<z.infer<typeof codeSchema>>({ resolver: zodResolver(codeSchema), defaultValues: { code: "" } });
  const manageForm = useForm<z.infer<typeof passwordCodeSchema>>({ resolver: zodResolver(passwordCodeSchema), defaultValues: { password: "", code: "" } });

  useEffect(() => {
    if (setup) void QRCode.toDataURL(setup.otpauthUri, { margin: 1, width: 200 }).then(setQr);
  }, [setup]);

  const fail = (e: unknown) => toast.error(errorMessage(e, tDynamic));

  const start = useMutation({ mutationFn: () => api.post<{ secret: string; otpauthUri: string }>("/api/v1/account/mfa/setup", undefined, { noCompany: true }), onSuccess: setSetup, onError: fail });
  const enable = useMutation({
    mutationFn: (v: { code: string }) => api.post<{ recoveryCodes: string[] }>("/api/v1/account/mfa/enable", v, { noCompany: true }),
    onSuccess: async (r) => { setCodes(r.recoveryCodes); setSetup(null); toast.success(t("account.mfaOn")); await onChanged(); },
    onError: fail,
  });
  const disable = useMutation({
    mutationFn: (v: z.infer<typeof passwordCodeSchema>) => api.post("/api/v1/account/mfa/disable", v, { noCompany: true }),
    onSuccess: async () => { manageForm.reset(); setCodes(null); toast.success(t("account.mfaOff")); await onChanged(); },
    onError: fail,
  });
  const regenerate = useMutation({
    mutationFn: (v: z.infer<typeof passwordCodeSchema>) => api.post<{ recoveryCodes: string[] }>("/api/v1/account/mfa/recovery-codes", v, { noCompany: true }),
    onSuccess: async (r) => { manageForm.reset(); setCodes(r.recoveryCodes); await onChanged(); },
    onError: fail,
  });

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{t("account.mfa")}</CardTitle>
          <Badge variant={account.mfaEnabled ? "default" : "secondary"} data-testid="mfa-status">
            {account.mfaEnabled ? t("account.mfaEnabled") : t("account.mfaDisabled")}
          </Badge>
        </div>
        <CardDescription>{t("account.mfaDescription")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {codes && <RecoveryCodes codes={codes} />}
        {!account.mfaEnabled && !setup && (
          <Button onClick={() => start.mutate()} disabled={start.isPending}><ShieldCheck className="size-4" />{t("account.enableMfa")}</Button>
        )}
        {!account.mfaEnabled && setup && (
          <div className="space-y-3">
            <p className="text-sm">{t("account.scanQr")}</p>
            {qr ? <img src={qr} alt="QR" width={200} height={200} className="rounded-md border bg-white p-1" /> : <Skeleton className="size-[200px]" />}
            <div className="text-xs text-muted-foreground">{t("account.manualKey")}: <code className="break-all font-mono" data-testid="mfa-secret">{setup.secret}</code></div>
            <form onSubmit={enableForm.handleSubmit((v) => enable.mutate(v))} className="flex items-end gap-2" noValidate>
              <TextField id="enable-code" label={t("auth.code")} inputMode="numeric" maxLength={6} autoComplete="one-time-code"
                error={enableForm.formState.errors.code && t("validation.totp")} {...enableForm.register("code")} />
              <Button type="submit" disabled={enable.isPending}>{t("auth.verify")}</Button>
            </form>
          </div>
        )}
        {account.mfaEnabled && (
          <form className="space-y-3" noValidate onSubmit={(e) => e.preventDefault()}>
            <p className="text-sm text-muted-foreground">{t("account.remaining", { count: account.recoveryCodesRemaining })}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField id="mfa-password" type="password" autoComplete="current-password" label={t("account.currentPassword")} {...manageForm.register("password")} />
              <TextField id="mfa-code" label={t("auth.code")} inputMode="numeric" maxLength={6} {...manageForm.register("code")} />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={regenerate.isPending} onClick={manageForm.handleSubmit((v) => regenerate.mutate(v))}>{t("account.regenerate")}</Button>
              <Button type="button" variant="destructive" disabled={disable.isPending} onClick={manageForm.handleSubmit((v) => disable.mutate(v))}>{t("account.disableMfa")}</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

const profileSchema = z.object({ fullName: z.string().trim().min(1).max(200), locale: z.enum(["vi", "en"]) });

function ProfileCard({ account, onChanged }: { account: Account; onChanged: () => Promise<void> }) {
  const { t, tDynamic, locale, setLocale } = useI18n();
  const form = useForm<z.infer<typeof profileSchema>>({ resolver: zodResolver(profileSchema), values: { fullName: account.fullName, locale: account.locale } });
  const save = useMutation({
    mutationFn: (v: z.infer<typeof profileSchema>) => api.patch<Account>("/api/v1/account", v, { noCompany: true }),
    onSuccess: async (a) => { if (a.locale !== locale) setLocale(a.locale); toast.success(t("common.saved")); await onChanged(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("account.profile")}</CardTitle>
        <CardDescription>{account.email}</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="fullName" label={t("account.fullName")} error={form.formState.errors.fullName && t("validation.required")} {...form.register("fullName")} />
            <TextField id="locale" label={t("account.locale")}>
              <select id="locale" className="h-9 rounded-md border bg-transparent px-3 text-sm" {...form.register("locale")}>
                <option value="vi">Tiếng Việt</option>
                <option value="en">English</option>
              </select>
            </TextField>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">{t("account.lastLogin")}</dt><dd>{formatDateTime(account.lastLoginAt, locale)}</dd>
              <dt className="text-muted-foreground">{t("account.passwordChangedAt")}</dt><dd>{formatDateTime(account.passwordChangedAt, locale)}</dd>
            </dl>
            <Button type="submit" className="self-start" disabled={save.isPending}>{t("common.save")}</Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

export function AccountSecurity() {
  const { t } = useI18n();
  const { user, refreshSession } = useSession();
  const queryClient = useQueryClient();
  const account = useQuery({ queryKey: ["account", user.id], queryFn: () => api.get<Account>("/api/v1/account", { noCompany: true }) });
  const onChanged = async () => {
    await queryClient.invalidateQueries({ queryKey: ["account"] });
    queryClient.removeQueries({ queryKey: ["c"] });
    await refreshSession();
  };
  if (account.error) return <ErrorState error={account.error} onRetry={() => account.refetch()} />;
  if (!account.data) return <Skeleton className="h-96" />;
  return (
    <div>
      <PageHeader title={t("account.title")} />
      {user.mustChangePassword && (
        <div role="alert" className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm" data-testid="must-change-password">
          {t("account.mustChange")}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <PasswordCard onChanged={onChanged} />
        {!user.mustChangePassword && <MfaCard account={account.data} onChanged={onChanged} />}
        {!user.mustChangePassword && <ProfileCard account={account.data} onChanged={onChanged} />}
      </div>
    </div>
  );
}
