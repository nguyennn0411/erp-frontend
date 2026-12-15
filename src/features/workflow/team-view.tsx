"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Plus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfDepartment, WfMember, WfRole } from "@/types/api";

import { EnumSelect, IdSelect, useMemberOptions } from "../hr/shared";
import { DEPARTMENTS, useWfTeam } from "./shared";

/** Department and rights each position has in the company's team sheet (F26 tab 09); still editable. */
const DEFAULTS: Record<WfRole, { department: WfDepartment; canReview: boolean; canApprove: boolean }> = {
  GD: { department: "SYS", canReview: true, canApprove: true }, QL: { department: "SYS", canReview: true, canApprove: true },
  RND: { department: "RND", canReview: false, canApprove: false }, CT: { department: "CNT", canReview: true, canApprove: false },
  DES: { department: "IMV", canReview: false, canApprove: false }, VE: { department: "IMV", canReview: false, canApprove: false },
  WEB: { department: "WEB", canReview: false, canApprove: false }, ADS: { department: "ADS", canReview: true, canApprove: false },
  FF: { department: "FUL", canReview: false, canApprove: false },
};
const ROLES = Object.keys(DEFAULTS) as WfRole[];

function MemberDialog({ member, taken, onClose }: { member?: WfMember; taken: string[]; onClose: () => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const members = useMemberOptions();
  const [userId, setUserId] = useState<string | null>(member?.userId ?? null);
  const [role, setRole] = useState<WfRole>(member?.roleCode ?? "CT");
  const [f, setF] = useState(member ? { department: member.department, canReview: member.canReview, canApprove: member.canApprove } : DEFAULTS.CT);
  const [active, setActive] = useState(member?.active ?? true);
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/workflow/team/${userId}`, { roleCode: role, ...f, active }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("workflow") }); onClose(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{member?.name ?? t("wf.addMember")}</DialogTitle></DialogHeader>
        <FieldGroup>
          {!member && <IdSelect id="tm-user" label={t("wf.member")} value={userId} onChange={setUserId} noneLabel="—"
            options={(members.data?.items ?? []).filter((m) => !taken.includes(m.userId)).map((m) => ({ id: m.userId, label: m.fullName || m.email }))} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <EnumSelect id="tm-role" label={t("wf.role")} value={role} values={ROLES} labelOf={(v) => t(`wf.roles.${v}`)} onChange={(v) => { setRole(v); setF(DEFAULTS[v]); }} />
            <EnumSelect id="tm-dept" label={t("wf.department")} value={f.department} values={DEPARTMENTS} labelOf={(v) => t(`wf.departments.${v}`)} onChange={(v) => setF((x) => ({ ...x, department: v }))} />
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="flex items-center gap-2"><Checkbox checked={f.canReview} onCheckedChange={(v) => setF((x) => ({ ...x, canReview: !!v }))} />{t("wf.canReview")}</label>
            <label className="flex items-center gap-2"><Checkbox checked={f.canApprove} onCheckedChange={(v) => setF((x) => ({ ...x, canApprove: !!v }))} />{t("wf.canApprove")}</label>
            <label className="flex items-center gap-2"><Checkbox checked={active} onCheckedChange={(v) => setActive(!!v)} />{t("wf.active")}</label>
          </div>
        </FieldGroup>
        <DialogFooter><Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button disabled={!userId || save.isPending} onClick={() => save.mutate()} data-testid="save-wf-member">{t("common.save")}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TeamView() {
  const { t } = useI18n();
  const { can } = useSession();
  const team = useWfTeam();
  const [dialog, setDialog] = useState<WfMember | "new" | null>(null);
  const manage = can("workflow:manage");
  const yes = (v: boolean) => (v ? t("common.yes") : "—");
  return (
    <div>
      <PageHeader title={t("wf.teamTitle")} description={t("wf.teamSubtitle")} actions={manage && <Button onClick={() => setDialog("new")} data-testid="add-wf-member"><Plus className="size-4" />{t("wf.addMember")}</Button>} />
      {team.data && team.data.members.length > 0 && team.data.singleApprover && (
        <p className="mb-4 flex items-center gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" data-testid="single-approver"><AlertTriangle className="size-4 shrink-0" />{t("wf.singleApprover")}</p>
      )}
      <Card className="gap-0 py-0">
        {team.isPending ? <TableSkeleton /> : team.error ? <ErrorState error={team.error} onRetry={() => team.refetch()} /> : team.data.members.length === 0 ? <EmptyState title={t("wf.noTeam")} /> : (
          <Table>
            <TableHeader><TableRow><TableHead>{t("wf.member")}</TableHead><TableHead>{t("wf.role")}</TableHead><TableHead>{t("wf.department")}</TableHead><TableHead>{t("wf.canReview")}</TableHead><TableHead>{t("wf.canApprove")}</TableHead><TableHead>{t("wf.active")}</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {team.data.members.map((m) => (
                <TableRow key={m.userId} data-testid="wf-member-row">
                  <TableCell>{m.name}</TableCell><TableCell>{t(`wf.roles.${m.roleCode}`)}</TableCell><TableCell>{t(`wf.departments.${m.department}`)}</TableCell>
                  <TableCell>{yes(m.canReview)}</TableCell><TableCell>{yes(m.canApprove)}</TableCell><TableCell>{m.active ? t("common.yes") : <Badge variant="secondary">{t("common.inactive")}</Badge>}</TableCell>
                  <TableCell className="text-right">{manage && <Button size="sm" variant="ghost" onClick={() => setDialog(m)}>{t("common.edit")}</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {dialog && <MemberDialog member={dialog === "new" ? undefined : dialog} taken={(team.data?.members ?? []).map((m) => m.userId)} onClose={() => setDialog(null)} />}
    </div>
  );
}
