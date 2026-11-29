"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import { TextField } from "@/components/common/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { api } from "@/lib/api";
import { applyFieldErrors, errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Branch, Department, Member, Page, Project, Role, Store } from "@/types/api";

export type DraftScope = "COMPANY" | "BRANCH" | "DEPARTMENT" | "PROJECT" | "STORE";
export type AssignmentDraft = { roleId: string; scopeType: DraftScope; scopeId: string | null };

type ScopeOption = { id: string; label: string };

function useScopeOptions(): Record<Exclude<DraftScope, "COMPANY">, ScopeOption[]> {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  const branches = useQuery({
    queryKey: key("branches", "options"),
    queryFn: () => api.get<Page<Branch>>("/api/v1/branches", { query: { size: 100 } }),
    enabled: canAnyScope("branch:read"),
  });
  const departments = useQuery({
    queryKey: key("departments", "all"),
    queryFn: () => api.get<Department[]>("/api/v1/departments/all"),
    enabled: canAnyScope("department:read"),
  });
  const projects = useQuery({
    queryKey: key("projects", "options"),
    queryFn: () => api.get<Page<Project>>("/api/v1/projects", { query: { size: 100 } }),
  });
  const storeList = useQuery({
    queryKey: key("stores"),
    queryFn: () => api.get<Store[]>("/api/v1/stores"),
    enabled: canAnyScope("store:read"),
  });
  return {
    BRANCH: (branches.data?.items ?? []).map((b) => ({ id: b.id, label: `${b.code} · ${b.name}` })),
    DEPARTMENT: (departments.data ?? []).map((d) => ({ id: d.id, label: `${d.code} · ${d.name}` })),
    PROJECT: (projects.data?.items ?? []).map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` })),
    STORE: (storeList.data ?? []).map((s) => ({ id: s.id, label: `${s.code} · ${s.name}` })),
  };
}

export function useRoles() {
  const key = useCompanyKey();
  const { can } = useSession();
  return useQuery({ queryKey: key("roles"), queryFn: () => api.get<Role[]>("/api/v1/roles"), enabled: can("role:read") || can("member:update") });
}

const SCOPE_LABEL = {
  BRANCH: "members.scopeBranch",
  DEPARTMENT: "members.scopeDepartment",
  PROJECT: "members.scopeProject",
  STORE: "members.scopeStore",
} as const;

/** Editable list of role assignments (role + company-wide, branch, department or project scope). */
export function AssignmentEditor({ value, onChange }: { value: AssignmentDraft[]; onChange: (v: AssignmentDraft[]) => void }) {
  const { t } = useI18n();
  const roles = useRoles();
  const options = useScopeOptions();
  const update = (i: number, patch: Partial<AssignmentDraft>) => onChange(value.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  return (
    <div className="space-y-2">
      <FieldLabel>{t("members.assignRoles")}</FieldLabel>
      {value.map((a, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2" data-testid="assignment-row">
          <Select value={a.roleId} onValueChange={(v) => update(i, { roleId: v })}>
            <SelectTrigger className="min-w-44 flex-1" aria-label={t("members.roles")}><SelectValue placeholder={t("members.roles")} /></SelectTrigger>
            <SelectContent>
              {(roles.data ?? []).map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={a.scopeType} onValueChange={(v) => update(i, { scopeType: v as AssignmentDraft["scopeType"], scopeId: null })}>
            <SelectTrigger className="w-36" aria-label={t("members.scope")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="COMPANY">{t("members.scopeCompany")}</SelectItem>
              {(Object.keys(SCOPE_LABEL) as (keyof typeof SCOPE_LABEL)[]).map((s) => (
                <SelectItem key={s} value={s} disabled={!options[s].length}>{t(SCOPE_LABEL[s])}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {a.scopeType !== "COMPANY" && (
            <Select value={a.scopeId ?? undefined} onValueChange={(v) => update(i, { scopeId: v })}>
              <SelectTrigger className="w-44" aria-label={t(SCOPE_LABEL[a.scopeType])}><SelectValue placeholder={t(SCOPE_LABEL[a.scopeType])} /></SelectTrigger>
              <SelectContent>
                {options[a.scopeType].map((o) => <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button type="button" variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={() => onChange([...value, { roleId: "", scopeType: "COMPANY", scopeId: null }])}>
        <Plus className="size-4" />{t("members.addRole")}
      </Button>
    </div>
  );
}

const cleanAssignments = (a: AssignmentDraft[]) =>
  a.filter((x) => x.roleId && (x.scopeType === "COMPANY" || x.scopeId)).map((x) => ({ roleId: x.roleId, scopeType: x.scopeType, scopeId: x.scopeId }));

export const addMemberSchema = z.object({
  email: z.email().max(320),
  fullName: z.string().max(200).optional(),
  initialPassword: z.string().max(128).optional(),
  jobTitle: z.string().max(150).optional(),
});
type AddValues = z.infer<typeof addMemberSchema>;

export function AddMemberDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const queryClient = useQueryClient();
  const [assignments, setAssignments] = useState<AssignmentDraft[]>([]);
  const form = useForm<AddValues>({ resolver: zodResolver(addMemberSchema), defaultValues: { email: "", fullName: "", initialPassword: "", jobTitle: "" } });
  const save = useMutation({
    mutationFn: (v: AddValues) => api.post<Member>("/api/v1/members", {
      email: v.email, fullName: v.fullName || null, initialPassword: v.initialPassword || null, jobTitle: v.jobTitle || null,
      roles: cleanAssignments(assignments),
    }),
    onSuccess: () => {
      toast.success(t("common.created"));
      void queryClient.invalidateQueries({ queryKey: key("members") });
      void queryClient.invalidateQueries({ queryKey: key("dashboard") });
      form.reset();
      setAssignments([]);
      onOpenChange(false);
    },
    onError: (e) => {
      if (!applyFieldErrors(e, form.setError)) toast.error(errorMessage(e, tDynamic));
    },
  });
  const e = form.formState.errors;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("members.addTitle")}</DialogTitle>
          <DialogDescription>{t("members.addHint")}</DialogDescription>
        </DialogHeader>
        <form id="add-member" onSubmit={form.handleSubmit((v) => save.mutate(v))} noValidate>
          <FieldGroup>
            <TextField id="m-email" type="email" label={t("common.email")} error={e.email && t("validation.email")} {...form.register("email")} />
            <TextField id="m-name" label={t("members.fullName")} hint={t("members.newUserOnly")} {...form.register("fullName")} />
            <TextField id="m-pass" type="password" autoComplete="new-password" label={t("members.initialPassword")} hint={t("account.passwordHint")} {...form.register("initialPassword")} />
            <TextField id="m-title" label={t("members.jobTitle")} {...form.register("jobTitle")} />
            <AssignmentEditor value={assignments} onChange={setAssignments} />
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button type="submit" form="add-member" disabled={save.isPending}>{t("common.create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditRolesDialog({ member, onClose }: { member: Member | null; onClose: () => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const queryClient = useQueryClient();
  const [assignments, setAssignments] = useState<AssignmentDraft[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (member && loadedFor !== member.id) {
    setLoadedFor(member.id);
    setAssignments(member.roles.map((r) => ({ roleId: r.roleId, scopeType: (["BRANCH", "DEPARTMENT", "PROJECT", "STORE"].includes(r.scopeType) ? r.scopeType : "COMPANY") as DraftScope, scopeId: r.scopeId })));
  }
  const save = useMutation({
    mutationFn: () => api.put<Member>(`/api/v1/members/${member!.id}/roles`, { roles: cleanAssignments(assignments), version: member!.version }),
    onSuccess: () => {
      toast.success(t("common.saved"));
      void queryClient.invalidateQueries({ queryKey: key("members") });
      void queryClient.invalidateQueries({ queryKey: key("me") });
      setLoadedFor(null);
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={!!member} onOpenChange={(o) => { if (!o) { setLoadedFor(null); onClose(); } }}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("members.editRoles")}</DialogTitle>
          <DialogDescription>{member?.fullName} · {member?.email}</DialogDescription>
        </DialogHeader>
        <AssignmentEditor value={assignments} onChange={setAssignments} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
