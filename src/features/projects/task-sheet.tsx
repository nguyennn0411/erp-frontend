"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, Plus, Send, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { TextField } from "@/components/common/form-field";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { Page, Priority, ProjectMember, TaskActivity, TaskCard, TaskComment, TaskDetail, TaskStatus } from "@/types/api";

import { EnumSelect, StatusBadge } from "../hr/shared";

export const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

export function useProjectMembers(projectId: string | undefined) {
  const key = useCompanyKey();
  return useQuery({
    queryKey: key("projects", projectId, "members"),
    queryFn: () => api.get<ProjectMember[]>(`/api/v1/projects/${projectId}/members`),
    enabled: !!projectId,
  });
}

function DetailsTab({ d, onChanged }: { d: TaskDetail; onChanged: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const members = useProjectMembers(d.task.projectId);
  const [title, setTitle] = useState(d.task.title);
  const [description, setDescription] = useState(d.description ?? "");
  const [priority, setPriority] = useState<Priority>(d.task.priority);
  const [startDate, setStartDate] = useState(d.task.startDate ?? "");
  const [dueDate, setDueDate] = useState(d.task.dueDate ?? "");
  const [estimate, setEstimate] = useState(d.estimateHours != null ? String(d.estimateHours) : "");
  const [item, setItem] = useState("");
  const [subtask, setSubtask] = useState("");
  const [dependency, setDependency] = useState("");
  const qc = useQueryClient();
  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); onChanged(); } catch (e) { toast.error(errorMessage(e, tDynamic)); }
  };
  const candidates = useQuery({
    queryKey: key("tasks", "candidates", d.task.projectId),
    queryFn: () => api.get<Page<TaskCard>>("/api/v1/tasks", { query: { projectId: d.task.projectId, size: 100, topLevel: true } }),
    enabled: d.permissions.canEdit,
  });
  const p = d.permissions;
  const assigned = new Set(d.task.assignees.map((a) => a.userId));
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <TextField id="t-title" label={t("tasks.title")} value={title} disabled={!p.canEdit} onChange={(e) => setTitle(e.target.value)} />
        <div>
          <label htmlFor="t-desc" className="text-sm font-medium">{t("tasks.description")}</label>
          <Textarea id="t-desc" rows={4} value={description} disabled={!p.canEdit} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <EnumSelect id="t-pri" label={t("projects.priority")} value={priority} values={PRIORITIES} labelOf={(v) => t(`projects.priorities.${v}`)} onChange={setPriority} />
          <TextField id="t-est" inputMode="decimal" label={t("tasks.estimate")} value={estimate} disabled={!p.canEdit} onChange={(e) => setEstimate(e.target.value)} />
          <TextField id="t-start" type="date" label={t("projects.startDate")} value={startDate} disabled={!p.canEdit} onChange={(e) => setStartDate(e.target.value)} />
          <TextField id="t-due" type="date" label={t("projects.dueDate")} value={dueDate} disabled={!p.canEdit} onChange={(e) => setDueDate(e.target.value)} />
        </div>
        {p.canEdit && (
          <Button size="sm" disabled={!title.trim()} onClick={() => run(() => api.put(`/api/v1/tasks/${d.task.id}`, {
            title, description: description || null, priority, startDate: startDate || null, dueDate: dueDate || null,
            estimateHours: estimate || null, version: d.task.version,
          }).then(() => toast.success(t("common.saved"))))}>{t("common.save")}</Button>
        )}
      </div>

      <Separator />
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("tasks.assignees")}</p>
        <div className="flex flex-wrap gap-2">
          {(members.data ?? []).filter((m) => m.active && (assigned.has(m.userId) || p.canAssign)).map((m) => (
            <label key={m.userId} className="flex items-center gap-1.5 rounded-md border px-2 py-1 text-sm">
              <Checkbox checked={assigned.has(m.userId)} disabled={!p.canAssign}
                onCheckedChange={(v) => {
                  const next = new Set(assigned);
                  if (v) next.add(m.userId); else next.delete(m.userId);
                  void run(() => api.put(`/api/v1/tasks/${d.task.id}/assignees`, { userIds: [...next] }));
                }} />
              {m.fullName ?? m.email}
            </label>
          ))}
          {d.task.assignees.length === 0 && !p.canAssign && <span className="text-sm text-muted-foreground">{t("tasks.unassigned")}</span>}
        </div>
      </div>

      <Separator />
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("tasks.checklist")} ({d.task.checklistDone}/{d.task.checklistTotal})</p>
        {d.checklist.map((c) => (
          <div key={c.id} className="flex items-center gap-2 text-sm">
            <Checkbox checked={c.done} disabled={!p.canEdit} aria-label={c.content}
              onCheckedChange={(v) => run(() => api.patch(`/api/v1/tasks/${d.task.id}/checklist/${c.id}`, { done: !!v }))} />
            <span className={c.done ? "flex-1 text-muted-foreground line-through" : "flex-1"}>{c.content}</span>
            {p.canEdit && <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => run(() => api.delete(`/api/v1/tasks/${d.task.id}/checklist/${c.id}`))}><X className="size-3.5" /></Button>}
          </div>
        ))}
        {p.canEdit && (
          <div className="flex gap-2">
            <Input value={item} onChange={(e) => setItem(e.target.value)} placeholder={t("tasks.addItem")} aria-label={t("tasks.addItem")} />
            <Button size="sm" variant="outline" disabled={!item.trim()} onClick={() => run(() => api.post(`/api/v1/tasks/${d.task.id}/checklist`, { content: item }).then(() => setItem("")))}><Plus className="size-4" /></Button>
          </div>
        )}
      </div>

      {!d.task.parentId && (
        <>
          <Separator />
          <div className="space-y-2">
            <p className="text-sm font-medium">{t("tasks.subtasks")} ({d.task.subtaskDone}/{d.task.subtaskCount})</p>
            {d.subtasks.map((s) => (
              <div key={s.id} className="flex items-center gap-2 text-sm">
                <span className="font-mono text-xs text-muted-foreground">{s.key}</span>
                <span className="flex-1">{s.title}</span>
                <StatusBadge status={s.status}>{t(`tasks.statuses.${s.status}`)}</StatusBadge>
              </div>
            ))}
            {p.canComment && d.myRole !== "VIEWER" && (
              <div className="flex gap-2">
                <Input value={subtask} onChange={(e) => setSubtask(e.target.value)} placeholder={t("tasks.addSubtask")} aria-label={t("tasks.addSubtask")} />
                <Button size="sm" variant="outline" disabled={!subtask.trim()} onClick={() => run(() => api.post(`/api/v1/projects/${d.task.projectId}/tasks`, {
                  task: { title: subtask }, parentId: d.task.id,
                }).then(() => { setSubtask(""); void qc.invalidateQueries({ queryKey: key("board") }); }))}><Plus className="size-4" /></Button>
              </div>
            )}
          </div>
        </>
      )}

      <Separator />
      <div className="space-y-2">
        <p className="text-sm font-medium">{t("tasks.dependencies")}</p>
        {d.dependsOn.map((r) => (
          <div key={r.id} className="flex items-center gap-2 text-sm">
            <Link2 className="size-3.5" /><span className="text-muted-foreground">{t("tasks.dependsOn")}</span>
            <span className="font-mono text-xs">{r.key}</span><span className="flex-1">{r.title}</span>
            <StatusBadge status={r.status}>{t(`tasks.statuses.${r.status}`)}</StatusBadge>
            {p.canEdit && <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => run(() => api.delete(`/api/v1/tasks/${d.task.id}/dependencies/${r.id}`))}><X className="size-3.5" /></Button>}
          </div>
        ))}
        {d.blocks.map((r) => (
          <div key={r.id} className="flex items-center gap-2 text-sm text-muted-foreground">
            <Link2 className="size-3.5" />{t("tasks.blocks")} <span className="font-mono text-xs">{r.key}</span> {r.title}
          </div>
        ))}
        {p.canEdit && (
          <div className="flex gap-2">
            <Select value={dependency} onValueChange={setDependency}>
              <SelectTrigger className="flex-1" aria-label={t("tasks.addDependency")}><SelectValue placeholder={t("tasks.addDependency")} /></SelectTrigger>
              <SelectContent>
                {(candidates.data?.items ?? []).filter((c) => c.id !== d.task.id && !d.dependsOn.some((x) => x.id === c.id))
                  .map((c) => <SelectItem key={c.id} value={c.id}>{c.key} · {c.title}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" disabled={!dependency} onClick={() => run(() => api.post(`/api/v1/tasks/${d.task.id}/dependencies`, { dependsOnId: dependency }).then(() => setDependency("")))}><Plus className="size-4" /></Button>
          </div>
        )}
      </div>
      <Separator />
      <p className="text-xs text-muted-foreground">
        {t("tasks.createdBy")}: {d.createdBy?.fullName ?? "—"} · {formatDateTime(d.createdAt, locale)}
        {d.completedAt && ` · ${t("tasks.statuses.DONE")}: ${formatDate(d.completedAt, locale)}`}
      </p>
      <p className="text-xs text-muted-foreground">{t("tasks.attachmentsBlocked")}</p>
    </div>
  );
}

function CommentsTab({ d }: { d: TaskDetail }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const comments = useQuery({ queryKey: key("tasks", d.task.id, "comments"), queryFn: () => api.get<TaskComment[]>(`/api/v1/tasks/${d.task.id}/comments`) });
  const send = useMutation({
    mutationFn: () => api.post(`/api/v1/tasks/${d.task.id}/comments`, { body }),
    onSuccess: () => { setBody(""); void qc.invalidateQueries({ queryKey: key("tasks", d.task.id) }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <div className="space-y-3">
      {(comments.data ?? []).map((c) => (
        <div key={c.id} className="rounded-md border p-2 text-sm" data-testid="task-comment">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span><b className="text-foreground">{c.author?.fullName ?? "—"}</b> · {formatDateTime(c.createdAt, locale)}{c.edited && ` · ${t("tasks.edited")}`}</span>
            {(c.mine || d.myRole === "MANAGER") && (
              <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={async () => {
                try { await api.delete(`/api/v1/tasks/${d.task.id}/comments/${c.id}`); await qc.invalidateQueries({ queryKey: key("tasks", d.task.id) }); }
                catch (e) { toast.error(errorMessage(e, tDynamic)); }
              }}><Trash2 className="size-3.5" /></Button>
            )}
          </div>
          <p className="whitespace-pre-wrap">{c.body}</p>
        </div>
      ))}
      {d.permissions.canComment && (
        <div className="flex gap-2">
          <Textarea rows={2} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("tasks.writeComment")} aria-label={t("tasks.writeComment")} />
          <Button disabled={!body.trim() || send.isPending} onClick={() => send.mutate()} aria-label={t("tasks.send")}><Send className="size-4" /></Button>
        </div>
      )}
    </div>
  );
}

function ActivityTab({ taskId }: { taskId: string }) {
  const { t, locale, tDynamic } = useI18n();
  const key = useCompanyKey();
  const activity = useQuery({ queryKey: key("tasks", taskId, "activity"), queryFn: () => api.get<TaskActivity[]>(`/api/v1/tasks/${taskId}/activity`) });
  const describe = (a: TaskActivity) => {
    try {
      const d = JSON.parse(a.details) as Record<string, unknown>;
      if (a.type === "status_changed") return `${t(`tasks.statuses.${d.from as TaskStatus}`)} → ${t(`tasks.statuses.${d.to as TaskStatus}`)}`;
      if (a.type === "assignees_changed") return (d.assignees as string[] | undefined)?.join(", ") ?? "";
      return (d.title ?? d.content ?? d.dependsOn ?? "") as string;
    } catch { return ""; }
  };
  return (
    <ul className="space-y-2 text-sm" data-testid="task-activity">
      {(activity.data ?? []).map((a) => (
        <li key={a.id}>
          <b>{a.actor?.fullName ?? "—"}</b> {tDynamic(`tasks.activityTypes.${a.type}`, a.type)} <span className="text-muted-foreground">{describe(a)}</span>
          <div className="text-xs text-muted-foreground">{formatDateTime(a.createdAt, locale)}</div>
        </li>
      ))}
    </ul>
  );
}

export function TaskSheet({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: key("tasks", taskId, "detail"),
    queryFn: () => api.get<TaskDetail>(`/api/v1/tasks/${taskId}`),
    enabled: !!taskId,
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: key("tasks") });
    void qc.invalidateQueries({ queryKey: key("board") });
    void qc.invalidateQueries({ queryKey: key("projects") });
  };
  const transition = async (status: TaskStatus) => {
    try { await api.post(`/api/v1/tasks/${taskId}/transition`, { status, version: detail.data?.task.version }); refresh(); }
    catch (e) { toast.error(errorMessage(e, tDynamic)); }
  };
  const d = detail.data;
  return (
    <Sheet open={!!taskId} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{d ? <><span className="font-mono text-sm text-muted-foreground">{d.task.key}</span> {d.task.title}</> : t("common.loading")}</SheetTitle>
          {d && <SheetDescription>{d.projectName}{d.parent && ` · ${t("tasks.parent")}: ${d.parent.key}`}</SheetDescription>}
        </SheetHeader>
        <div className="px-4 pb-6">
          {detail.isPending ? <TableSkeleton rows={6} /> : detail.error ? <ErrorState error={detail.error} onRetry={() => detail.refetch()} /> : d && (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <StatusBadge status={d.task.status}>{t(`tasks.statuses.${d.task.status}`)}</StatusBadge>
                <Badge variant="outline">{t(`projects.priorities.${d.task.priority}`)}</Badge>
                {d.task.overdue && <Badge variant="destructive">{t("tasks.overdue")}</Badge>}
                {d.permissions.allowedStatuses.map((s) => (
                  <Button key={s} size="sm" variant="outline" onClick={() => transition(s)} data-testid={`transition-${s}`}>→ {t(`tasks.statuses.${s}`)}</Button>
                ))}
                {d.permissions.canDelete && (
                  <ConfirmDialog trigger={<Button size="sm" variant="ghost"><Trash2 className="size-4 text-destructive" /></Button>} title={t("common.delete")}
                    description={t("tasks.deleteConfirm")} onConfirm={async () => {
                      try { await api.delete(`/api/v1/tasks/${d.task.id}`); refresh(); onClose(); } catch (e) { toast.error(errorMessage(e, tDynamic)); }
                    }} />
                )}
              </div>
              <Tabs defaultValue="details">
                <TabsList>
                  <TabsTrigger value="details">{t("tasks.description")}</TabsTrigger>
                  <TabsTrigger value="comments">{t("tasks.comments")}</TabsTrigger>
                  <TabsTrigger value="activity">{t("tasks.activity")}</TabsTrigger>
                </TabsList>
                <TabsContent value="details"><DetailsTab key={d.task.version} d={d} onChanged={refresh} /></TabsContent>
                <TabsContent value="comments"><CommentsTab d={d} /></TabsContent>
                <TabsContent value="activity"><ActivityTab taskId={d.task.id} /></TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
