"use client";

import type { ComponentProps, ReactNode } from "react";

import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

/** Labelled input wired for react-hook-form `register()` spreads, with accessible error text. */
export function TextField({
  id,
  label,
  error,
  hint,
  children,
  ...input
}: { id: string; label: string; error?: string; hint?: string; children?: ReactNode } & ComponentProps<typeof Input>) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {children ?? <Input id={id} aria-invalid={!!error} {...input} />}
      {hint && !error && <FieldDescription>{hint}</FieldDescription>}
      <FieldError errors={error ? [{ message: error }] : undefined} />
    </Field>
  );
}
