"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { WfDepartment, WfProductRow, WfStatus, WfTask, WfTeam } from "@/types/api";

import { StatusBadge } from "../hr/shared";

export const DEPARTMENTS: WfDepartment[] = ["RND", "CNT", "IMV", "WEB", "ADS", "FUL", "SYS"];
export const NEEDS_C2: WfDepartment[] = ["CNT", "IMV", "WEB", "ADS"];
const TONE: Record<WfStatus, string> = { TODO: "TODO", IN_PROGRESS: "IN_PROGRESS", QC_PENDING: "SUBMITTED", REVISION: "REJECTED", APPROVED: "APPROVED",
  DONE: "DONE", BLOCKED: "ABSENT", CANCELLED: "INACTIVE" };

export function useWfTeam() {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("workflow", "team"), queryFn: () => api.get<WfTeam>("/api/v1/workflow/team") });
}

export function useWfProducts() {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("workflow", "products"), queryFn: () => api.get<WfProductRow[]>("/api/v1/workflow/products") });
}

/** Runs one workflow command and refreshes everything that may have changed with it. */
export function useWfRun(onDone?: () => void) {
  const { tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ method = "post", path, body }: { method?: "post" | "put" | "delete"; path: string; body?: unknown }) =>
      method === "delete" ? api.delete<unknown>(`/api/v1/workflow${path}`) : api[method]<unknown>(`/api/v1/workflow${path}`, body),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: key("workflow") }); onDone?.(); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
}

export function WfStatusBadge({ status }: { status: WfStatus }) {
  const { t } = useI18n();
  return <StatusBadge status={TONE[status]}>{t(`wf.statuses.${status}`)}</StatusBadge>;
}

export function Deadline({ task }: { task: WfTask }) {
  const { t, locale } = useI18n();
  return (
    <span className={task.deadlineFlag === "OVERDUE" ? "font-medium text-destructive" : task.deadlineFlag === "DUE_SOON" ? "font-medium text-amber-700 dark:text-amber-400" : undefined}>
      {formatDate(task.deadline, locale)}{task.deadlineFlag && ` · ${t(`wf.flags.${task.deadlineFlag}`)}`}
    </span>
  );
}

/** Compact task used by the board, the QC queue and the product page. */
export function TaskCard({ task, onOpen, showStatus }: { task: WfTask; onOpen: (id: string) => void; showStatus?: boolean }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={() => onOpen(task.id)} data-testid="wf-task"
      className="w-full space-y-1.5 rounded-md border bg-card p-2.5 text-left text-sm shadow-xs hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring">
      <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Badge variant={task.priority === "P1" ? "destructive" : "outline"}>{task.priority}</Badge>
        {t(`wf.departments.${task.department}`)}{task.productCode && ` · ${task.productCode}`}
        {showStatus && <WfStatusBadge status={task.status} />}
      </span>
      <span className="block font-medium">{task.name}</span>
      {task.status === "BLOCKED" && task.blockedKind && (
        <span className="block text-xs text-destructive">{task.blockedKind === "C2" ? task.blockedReason : `${t(`wf.blockedKinds.${task.blockedKind}`)}${task.blockedKind === "TASK" ? ` ${task.dependsOnNumber}` : ""}: ${task.blockedReason}`}</span>
      )}
      <span className="flex flex-wrap justify-between gap-x-2 text-xs text-muted-foreground"><span>{task.assigneeName}</span><Deadline task={task} /></span>
    </button>
  );
}
