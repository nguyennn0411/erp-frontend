"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { sessionQueryKey } from "@/providers/session-provider";
import type { LoginResponse } from "@/types/api";

export const loginSchema = z.object({
  email: z.email().max(320),
  password: z.string().min(1).max(128),
});

const totpSchema = z.object({ code: z.string().regex(/^\d{6}$/) });
const recoverySchema = z.object({ recoveryCode: z.string().trim().min(8).max(32) });

export function LoginForm() {
  const { t, tDynamic } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [step, setStep] = useState<"password" | "mfa">("password");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async (res: LoginResponse) => {
    queryClient.clear();
    await queryClient.fetchQuery({ queryKey: sessionQueryKey, queryFn: () => api.get("/api/v1/auth/session") });
    router.replace(res.user?.mustChangePassword ? "/account/security" : "/dashboard");
  };

  const passwordForm = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const totpForm = useForm<z.infer<typeof totpSchema>>({ resolver: zodResolver(totpSchema), defaultValues: { code: "" } });
  const recoveryForm = useForm<z.infer<typeof recoverySchema>>({
    resolver: zodResolver(recoverySchema),
    defaultValues: { recoveryCode: "" },
  });

  const onPassword = passwordForm.handleSubmit(async (values) => {
    setError(null);
    try {
      const res = await api.post<LoginResponse>("/api/v1/auth/login", values);
      if (res.status === "MFA_REQUIRED") {
        setStep("mfa");
        return;
      }
      await finish(res);
    } catch (e) {
      setError(errorMessage(e, tDynamic));
      passwordForm.setValue("password", "");
    }
  });

  const onMfa = async (payload: { code?: string; recoveryCode?: string }) => {
    setError(null);
    try {
      const res = await api.post<LoginResponse>("/api/v1/auth/mfa/verify", payload);
      await finish(res);
    } catch (e) {
      const message = errorMessage(e, tDynamic);
      setError(message);
      if (e instanceof Error && "code" in e && ["MFA_SESSION_EXPIRED", "MFA_TOO_MANY_ATTEMPTS"].includes(String(e.code))) {
        setStep("password");
      }
    }
  };

  if (step === "mfa") {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-semibold">{t("auth.mfaTitle")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{useRecovery ? t("account.recoveryHint") : t("auth.mfaSubtitle")}</p>
        </div>
        {useRecovery ? (
          <form onSubmit={recoveryForm.handleSubmit((v) => onMfa({ recoveryCode: v.recoveryCode }))} noValidate>
            <FieldGroup>
              <Field data-invalid={!!recoveryForm.formState.errors.recoveryCode}>
                <FieldLabel htmlFor="recoveryCode">{t("auth.recoveryCode")}</FieldLabel>
                <Input id="recoveryCode" autoComplete="one-time-code" placeholder="XXXXX-XXXXX" {...recoveryForm.register("recoveryCode")} />
                <FieldError errors={[recoveryForm.formState.errors.recoveryCode ? { message: t("validation.required") } : undefined]} />
              </Field>
              <SubmitButton busy={recoveryForm.formState.isSubmitting} label={t("auth.verify")} />
            </FieldGroup>
          </form>
        ) : (
          <form onSubmit={totpForm.handleSubmit((v) => onMfa({ code: v.code }))} noValidate>
            <FieldGroup>
              <Field data-invalid={!!totpForm.formState.errors.code}>
                <FieldLabel htmlFor="code">{t("auth.code")}</FieldLabel>
                <Input
                  id="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  className="text-center text-lg tracking-[0.5em]"
                  {...totpForm.register("code")}
                />
                <FieldError errors={[totpForm.formState.errors.code ? { message: t("validation.totp") } : undefined]} />
              </Field>
              <SubmitButton busy={totpForm.formState.isSubmitting} label={t("auth.verify")} />
            </FieldGroup>
          </form>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-between text-sm">
          <button type="button" className="text-primary hover:underline" onClick={() => setUseRecovery((v) => !v)}>
            {useRecovery ? t("auth.useTotp") : t("auth.useRecovery")}
          </button>
          <button type="button" className="text-muted-foreground hover:underline" onClick={() => { setStep("password"); setError(null); }}>
            {t("auth.backToLogin")}
          </button>
        </div>
      </div>
    );
  }

  const errs = passwordForm.formState.errors;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{t("auth.signInTitle")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("auth.signInSubtitle")}</p>
      </div>
      <form onSubmit={onPassword} noValidate>
        <FieldGroup>
          <Field data-invalid={!!errs.email}>
            <FieldLabel htmlFor="email">{t("auth.email")}</FieldLabel>
            <Input id="email" type="email" autoComplete="username" aria-invalid={!!errs.email} {...passwordForm.register("email")} />
            <FieldError errors={[errs.email ? { message: t("validation.email") } : undefined]} />
          </Field>
          <Field data-invalid={!!errs.password}>
            <FieldLabel htmlFor="password">{t("auth.password")}</FieldLabel>
            <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errs.password} {...passwordForm.register("password")} />
            <FieldError errors={[errs.password ? { message: t("validation.required") } : undefined]} />
          </Field>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <SubmitButton busy={passwordForm.formState.isSubmitting} label={t("auth.signIn")} busyLabel={t("auth.signingIn")} />
        </FieldGroup>
      </form>
    </div>
  );
}

function SubmitButton({ busy, label, busyLabel }: { busy: boolean; label: string; busyLabel?: string }) {
  return (
    <Button type="submit" className="w-full" disabled={busy}>
      {busy && <Loader2 className="size-4 animate-spin" />}
      {busy ? (busyLabel ?? label) : label}
    </Button>
  );
}
