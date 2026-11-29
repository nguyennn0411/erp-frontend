"use client";

import { useMemo, useState, type DragEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CheckSquare, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Board, Milestone, Page, Priority, Project, ProjectStatus, TaskCard, TaskStatus } from "@/types/api";

import { EnumSelect, IdSelect, StatusBadge, useDepartments, useMemberOptions } from "../hr/shared";
import { PRIORITIES, TaskSheet, useProjectMembers } from "./task-sheet";

const STATUSES: ProjectStatus[] = ["PLANNING", "ACTIVE", "ON_HOLD", "COMPLETED", "CANCELLED"];
const BOARD_COLUMNS: TaskStatus[] = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "CANCELLED"];

function ProjectDialog({ project, open, onOpenChange }: { project: Project | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const departments = useDepartments();
  const members = useMemberOptions();
  const [shown, setShown] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("PLANNING");
  const [priority, setPriority] = useState<Priority>("MEDIUM");
  const [startDate, setStartDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [ownerUserId, setOwnerUserId] = useState<string | null>(null);
  const marker = open ? (project?.id ?? "new") : null;
  if (marker !== shown) {
    setShown(marker);
    setCode(project?.code ?? ""); setName(project?.name ?? ""); setDescription(project?.description ?? "");
    setStatus(project?.status ?? "PLANNING"); setPriority(project?.priority ?? "MEDIUM"); setStartDate(project?.startDate ?? "");
    setDueDate(project?.dueDate ?? ""); setDepartmentId(project?.departmentId ?? null); setOwnerUserId(project?.ownerUserId ?? null);
  }
  const validCode = /^[A-Za-z][A-Za-z0-9]{1,19}$/.test(code);
  const save = useMutation({
    mutationFn: () => {
      const body = { code, name, description: description || null, status, priority, startDate: startDate || null, dueDate: dueDate || null, departmentId, ownerUserId };
      return project ? api.put<Project>(`/api/v1/projects/${project.id}`, { ...body, version: project.version }) : api.post<Project>("/api/v1/projects", body);
    },
    onSuccess: (p) => {
      toast.success(project ? t("common.saved") : t("common.created"));
      void qc.invalidateQueries({ queryKey: key("projects") });
      void qc.invalidateQueries({ queryKey: key("board") });
      onOpenChange(false);
      if (!project) router.push(`/work/projects/${p.id}`);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const ownerOptions = (members.data?.items ?? []).map((m) => ({ id: m.userId, label: m.fullName }));
  if (project && !ownerOptions.some((o) => o.id === project.ownerUserId)) ownerOptions.push({ id: project.ownerUserId, label: project.ownerName ?? "—" });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>{project ? t("projects.edit") : t("projects.add")}</DialogTitle></DialogHeader>
        <FieldGroup className="grid gap-3 sm:grid-cols-2">
          <TextField id="pj-code" label={t("projects.code")} hint={t("projects.codeHint")} value={code} disabled={!!project}
            onChange={(e) => setCode(e.target.value.toUpperCase())} error={code && !validCode ? t("validation.code") : undefined} />
          <TextField id="pj-name" label={t("common.name")} value={name} onChange={(e) => setName(e.target.value)} />
          <EnumSelect id="pj-status" label={t("common.status")} value={status} values={STATUSES} labelOf={(v) => t(`projects.statuses.${v}`)} onChange={setStatus} />
          <EnumSelect id="pj-pri" label={t("projects.priority")} value={priority} values={PRIORITIES} labelOf={(v) => t(`projects.priorities.${v}`)} onChange={setPriority} />
          <TextField id="pj-start" type="date" label={t("projects.startDate")} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <TextField id="pj-due" type="date" label={t("projects.dueDate")} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <IdSelect id="pj-dept" label={t("org.department")} noneLabel={t("org.none")} value={departmentId} onChange={setDepartmentId}
            options={(departments.data ?? []).map((d) => ({ id: d.id, label: d.name }))} />
          {ownerOptions.length > 0 && <IdSelect id="pj-owner" label={t("projects.owner")} value={ownerUserId} onChange={setOwnerUserId} options={ownerOptions} noneLabel="—" />}
          <div className="sm:col-span-2">
            <label htmlFor="pj-desc" className="text-sm font-medium">{t("org.description")}</label>
            <Textarea id="pj-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!validCode || !name.trim() || save.isPending} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const helper = columnHelper<Project>();

export function ProjectsView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>(null);
  const [open, setOpen] = useState(false);
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: key("projects", { query, status, page, sort }),
    queryFn: () => api.get<Page<Project>>("/api/v1/projects", { query: { q: query, status: status === "ALL" ? undefined : status, page, size: 20, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("code", { header: t("projects.code"), cell: (c) => <Link href={`/work/projects/${c.row.original.id}`} className="font-mono text-xs hover:underline">{c.getValue()}</Link> }),
    helper.accessor("name", { header: t("common.name"), cell: (c) => <Link href={`/work/projects/${c.row.original.id}`} className="font-medium hover:underline">{c.getValue()}</Link> }),
    helper.accessor("ownerName", { header: t("projects.owner"), cell: (c) => c.getValue() ?? "—" }),
    helper.accessor("priority", { header: t("projects.priority"), cell: (c) => t(`projects.priorities.${c.getValue()}`) }),
    helper.accessor("dueDate", { header: t("projects.dueDate"), cell: (c) => formatDate(c.getValue(), locale) }),
    helper.accessor("progress", {
      header: t("projects.progress"),
      cell: (c) => (
        <div className="flex min-w-32 items-center gap-2">
          <div className="h-1.5 flex-1 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-primary" style={{ width: `${c.getValue()}%` }} /></div>
          <span className="text-xs text-muted-foreground">{t("projects.tasksCount", { done: c.row.original.taskDone, total: c.row.original.taskTotal })}</span>
        </div>
      ),
    }),
    helper.accessor("myRole", { header: t("projects.myRole"), cell: (c) => t(`projects.roles.${c.getValue()}`) }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`projects.statuses.${c.getValue()}`)}</StatusBadge> }),
  ]), [t, locale]);
  return (
    <div>
      <PageHeader title={t("projects.title")} description={t("projects.subtitle")}
        actions={can("project:create") && <Button onClick={() => setOpen(true)}><Plus className="size-4" />{t("projects.add")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              {STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`projects.statuses.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(p) => p.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("projects.empty")} sortable={["code", "name", "priority", "dueDate", "status"]}
          sort={sort} onSortChange={setSort} rowTestId="project-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      <ProjectDialog project={null} open={open} onOpenChange={setOpen} />
    </div>
  );
}

function TaskCardView({ c, draggable, onOpen, onDragStart, moveOptions, onMove }: {
  c: TaskCard; draggable: boolean; onOpen: () => void; onDragStart: (e: DragEvent) => void;
  moveOptions: TaskStatus[]; onMove: (s: TaskStatus) => void;
}) {
  const { t, locale } = useI18n();
  return (
    <div draggable={draggable} onDragStart={onDragStart} data-testid="task-card" data-task-id={c.id}
      className={cn("rounded-md border bg-card p-2.5 text-sm shadow-xs", draggable && "cursor-grab active:cursor-grabbing")}>
      <button type="button" className="w-full text-left" onClick={onOpen}>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-muted-foreground">{c.key}</span>
          <Badge variant={c.priority === "URGENT" || c.priority === "HIGH" ? "destructive" : "outline"} className="text-[10px]">{t(`projects.priorities.${c.priority}`)}</Badge>
        </div>
        <p className="font-medium leading-snug">{c.title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {c.dueDate && <span className={cn("inline-flex items-center gap-1", c.overdue && "text-destructive")}><CalendarClock className="size-3" />{formatDate(c.dueDate, locale)}</span>}
          {c.checklistTotal > 0 && <span className="inline-flex items-center gap-1"><CheckSquare className="size-3" />{c.checklistDone}/{c.checklistTotal}</span>}
          {c.subtaskCount > 0 && <span>{t("tasks.subtasks")}: {c.subtaskDone}/{c.subtaskCount}</span>}
        </div>
        <div className="mt-1 text-xs">{c.assignees.length ? c.assignees.map((a) => a.fullName).join(", ") : <span className="text-muted-foreground">{t("tasks.unassigned")}</span>}</div>
      </button>
      {moveOptions.length > 0 && (
        <Select value="" onValueChange={(v) => onMove(v as TaskStatus)}>
          <SelectTrigger size="sm" className="mt-2 h-7 w-full text-xs" aria-label={t("tasks.moveTo")}><SelectValue placeholder={t("tasks.moveTo")} /></SelectTrigger>
          <SelectContent>{moveOptions.map((s) => <SelectItem key={s} value={s}>{t(`tasks.statuses.${s}`)}</SelectItem>)}</SelectContent>
        </Select>
      )}
    </div>
  );
}

function AddTaskInline({ projectId, status }: { projectId: string; status: TaskStatus }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const add = useMutation({
    mutationFn: () => api.post(`/api/v1/projects/${projectId}/tasks`, { task: { title }, status }),
    onSuccess: () => { setTitle(""); void qc.invalidateQueries({ queryKey: key("board", projectId) }); void qc.invalidateQueries({ queryKey: key("projects") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <form className="flex gap-1" onSubmit={(e) => { e.preventDefault(); if (title.trim()) add.mutate(); }}>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("tasks.addTask")} className="h-8 text-sm" aria-label={t("tasks.addTask")} />
      <Button type="submit" size="sm" variant="ghost" disabled={!title.trim() || add.isPending} aria-label={t("tasks.addTask")}><Plus className="size-4" /></Button>
    </form>
  );
}

function KanbanBoard({ projectId, onOpen }: { projectId: string; onOpen: (id: string) => void }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { user } = useSession();
  const board = useQuery({ queryKey: key("board", projectId), queryFn: () => api.get<Board>(`/api/v1/projects/${projectId}/board`) });
  const [dragging, setDragging] = useState<TaskCard | null>(null);
  const [hover, setHover] = useState<TaskStatus | null>(null);
  const move = useMutation({
    mutationFn: ({ card, status, index }: { card: TaskCard; status: TaskStatus; index: number }) =>
      api.post<Board>(`/api/v1/tasks/${card.id}/move`, { status, index, version: card.version }),
    onSuccess: (b) => { qc.setQueryData(key("board", projectId), b); void qc.invalidateQueries({ queryKey: key("projects") }); },
    onError: (e) => { toast.error(errorMessage(e, tDynamic)); void board.refetch(); },
  });
  if (board.isPending) return <TableSkeleton />;
  if (board.error) return <ErrorState error={board.error} onRetry={() => board.refetch()} />;
  const b = board.data;
  const manager = b.myRole === "MANAGER";
  const participates = (c: TaskCard) => manager || (b.myRole === "MEMBER" && c.assignees.some((a) => a.userId === user.id));
  // UI hint mirroring the backend rules; the API is authoritative (it also accepts tasks the member created).
  const work: Record<TaskStatus, TaskStatus[]> = { TODO: ["IN_PROGRESS"], IN_PROGRESS: ["TODO", "IN_REVIEW"], IN_REVIEW: ["IN_PROGRESS"], DONE: [], CANCELLED: [] };
  const control: Record<TaskStatus, TaskStatus[]> = {
    TODO: ["IN_PROGRESS", "DONE", "CANCELLED"], IN_PROGRESS: ["TODO", "IN_REVIEW", "DONE", "CANCELLED"], IN_REVIEW: ["IN_PROGRESS", "DONE", "CANCELLED"],
    DONE: ["IN_PROGRESS"], CANCELLED: ["TODO"],
  };
  const optionsFor = (c: TaskCard) => (b.closed || !participates(c) ? [] : (manager ? control : work)[c.status]);
  const drop = (status: TaskStatus, e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setHover(null);
    if (!dragging) return;
    const col = b.columns.find((c) => c.status === status)!;
    const cards = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-task-id]"));
    let index = cards.findIndex((el) => e.clientY < el.getBoundingClientRect().top + el.offsetHeight / 2);
    if (index < 0) index = col.tasks.length;
    const card = dragging;
    setDragging(null);
    if (card.status === status && col.tasks[index]?.id === card.id) return;
    move.mutate({ card, status, index });
  };
  return (
    <div className="space-y-2">
      {b.closed && <p className="text-sm text-muted-foreground">{t("projects.closedHint")}</p>}
      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-5" data-testid="kanban">
        {BOARD_COLUMNS.map((status) => {
          const col = b.columns.find((c) => c.status === status)!;
          const allowed = dragging ? status === dragging.status || optionsFor(dragging).includes(status) : false;
          return (
            <div key={status} data-testid={`column-${status}`}
              onDragOver={(e) => { if (allowed) { e.preventDefault(); setHover(status); } }}
              onDragLeave={() => setHover((h) => (h === status ? null : h))}
              onDrop={(e) => drop(status, e)}
              className={cn("flex min-h-40 min-w-60 flex-col gap-2 rounded-lg bg-muted/50 p-2", hover === status && "ring-2 ring-primary", dragging && !allowed && "opacity-50")}>
              <div className="flex items-center justify-between px-1 text-sm font-medium">
                <span>{t(`tasks.statuses.${status}`)}</span><span className="text-xs text-muted-foreground">{col.tasks.length}</span>
              </div>
              {col.tasks.map((c) => (
                <TaskCardView key={c.id} c={c} draggable={optionsFor(c).length > 0 || (!b.closed && participates(c))}
                  onOpen={() => onOpen(c.id)} onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; setDragging(c); }}
                  moveOptions={optionsFor(c)} onMove={(s) => move.mutate({ card: c, status: s, index: 0 })} />
              ))}
              {col.tasks.length === 0 && <p className="px-1 py-4 text-center text-xs text-muted-foreground">{t("tasks.emptyColumn")}</p>}
              {!b.closed && b.myRole !== "VIEWER" && (status === "TODO" || status === "IN_PROGRESS") && <AddTaskInline projectId={projectId} status={status} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const cardHelper = columnHelper<TaskCard>();

export function TaskList({ projectId, mine, onOpen }: { projectId?: string; mine?: boolean; onOpen: (id: string) => void }) {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("ALL");
  const [openOnly, setOpenOnly] = useState(true);
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "dueDate", dir: "asc" });
  const query = useDebounce(q, 300);
  const list = useQuery({
    queryKey: key("tasks", "list", { projectId, mine, query, status, openOnly, page, sort }),
    queryFn: () => api.get<Page<TaskCard>>("/api/v1/tasks", {
      query: { projectId, mine: mine ? true : undefined, q: query, status: status === "ALL" ? undefined : status, open: openOnly || undefined, page, size: 20, sort: sortParam(sort) },
    }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => cardHelper.columns([
    cardHelper.accessor("key", { header: "#", cell: (c) => <span className="font-mono text-xs">{c.getValue()}</span> }),
    cardHelper.accessor("title", { header: t("tasks.title"), cell: (c) => <button type="button" className="text-left font-medium hover:underline" onClick={() => onOpen(c.row.original.id)}>{c.getValue()}</button> }),
    cardHelper.accessor("assignees", { header: t("tasks.assignees"), cell: (c) => c.getValue().map((a) => a.fullName).join(", ") || "—" }),
    cardHelper.accessor("priority", { header: t("projects.priority"), cell: (c) => t(`projects.priorities.${c.getValue()}`) }),
    cardHelper.accessor("dueDate", { header: t("projects.dueDate"), cell: (c) => <span className={c.row.original.overdue ? "text-destructive" : ""}>{formatDate(c.getValue(), locale)}</span> }),
    cardHelper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`tasks.statuses.${c.getValue()}`)}</StatusBadge> }),
  ]), [t, locale, onOpen]);
  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
        <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("common.search")} />
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
          <SelectTrigger className="sm:w-44" aria-label={t("common.status")}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">{t("common.all")}</SelectItem>
            {BOARD_COLUMNS.map((s) => <SelectItem key={s} value={s}>{t(`tasks.statuses.${s}`)}</SelectItem>)}
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={openOnly} onCheckedChange={(v) => { setOpenOnly(!!v); setPage(0); }} />{t("tasks.openOnly")}</label>
      </div>
      <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
        onRetry={() => list.refetch()} emptyText={t("tasks.empty")} sortable={["title", "priority", "dueDate", "status"]} sort={sort}
        onSortChange={setSort} rowTestId="task-row" />
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
    </Card>
  );
}

function MembersTab({ project }: { project: Project }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const members = useProjectMembers(project.id);
  const companyMembers = useMemberOptions();
  const manager = project.myRole === "MANAGER";
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<"MANAGER" | "MEMBER" | "VIEWER">("MEMBER");
  const refresh = () => qc.invalidateQueries({ queryKey: key("projects", project.id, "members") });
  const set = async (uid: string, r: string) => {
    try { await api.put(`/api/v1/projects/${project.id}/members`, { userId: uid, role: r }); await refresh(); }
    catch (e) { toast.error(errorMessage(e, tDynamic)); }
  };
  const existing = new Set((members.data ?? []).map((m) => m.userId));
  return (
    <Card>
      <CardContent className="space-y-3">
        {manager && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-60 flex-1">
              <IdSelect id="pm-user" label={t("projects.addMember")} value={userId} onChange={setUserId}
                options={(companyMembers.data?.items ?? []).filter((m) => !existing.has(m.userId)).map((m) => ({ id: m.userId, label: `${m.fullName} (${m.email})` }))} />
            </div>
            <div className="w-40"><EnumSelect id="pm-role" label={t("projects.myRole")} value={role} values={["MANAGER", "MEMBER", "VIEWER"] as const} labelOf={(v) => t(`projects.roles.${v}`)} onChange={setRole} /></div>
            <Button disabled={!userId} onClick={async () => { await set(userId!, role); setUserId(null); }}><Plus className="size-4" />{t("projects.addMember")}</Button>
          </div>
        )}
        <ul className="divide-y text-sm">
          {(members.data ?? []).map((m) => (
            <li key={m.userId} className="flex items-center gap-3 py-2" data-testid="project-member">
              <span className="flex-1">{m.fullName} <span className="text-muted-foreground">{m.email}</span>{m.owner && <Badge variant="outline" className="ml-2">{t("projects.owner")}</Badge>}</span>
              {manager && !m.owner ? (
                <Select value={m.role} onValueChange={(v) => set(m.userId, v)}>
                  <SelectTrigger className="w-36" aria-label={t("projects.myRole")}><SelectValue /></SelectTrigger>
                  <SelectContent>{(["MANAGER", "MEMBER", "VIEWER"] as const).map((r) => <SelectItem key={r} value={r}>{t(`projects.roles.${r}`)}</SelectItem>)}</SelectContent>
                </Select>
              ) : <span>{t(`projects.roles.${m.role}`)}</span>}
              {manager && !m.owner && (
                <Button variant="ghost" size="icon" aria-label={t("projects.removeMember")} onClick={async () => {
                  try { await api.delete(`/api/v1/projects/${project.id}/members/${m.userId}`); await refresh(); } catch (e) { toast.error(errorMessage(e, tDynamic)); }
                }}><Trash2 className="size-4 text-destructive" /></Button>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function MilestonesTab({ project }: { project: Project }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const manager = project.myRole === "MANAGER";
  const list = useQuery({ queryKey: key("projects", project.id, "milestones"), queryFn: () => api.get<Milestone[]>(`/api/v1/projects/${project.id}/milestones`) });
  const [name, setName] = useState("");
  const [due, setDue] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: key("projects", project.id, "milestones") });
  const run = async (fn: () => Promise<unknown>) => { try { await fn(); await refresh(); } catch (e) { toast.error(errorMessage(e, tDynamic)); } };
  return (
    <Card>
      <CardContent className="space-y-3">
        {manager && (
          <div className="flex flex-wrap gap-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("projects.milestoneName")} className="flex-1" aria-label={t("projects.milestoneName")} />
            <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="w-44" aria-label={t("projects.dueDate")} />
            <Button disabled={!name.trim() || !due} onClick={() => run(() => api.post(`/api/v1/projects/${project.id}/milestones`, { name, dueDate: due }).then(() => { setName(""); setDue(""); }))}>
              <Plus className="size-4" />{t("projects.addMilestone")}
            </Button>
          </div>
        )}
        {(list.data ?? []).length === 0 ? <EmptyState title={t("common.noData")} /> : (
          <ul className="divide-y text-sm">
            {list.data!.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2">
                <Checkbox checked={m.status === "DONE"} disabled={!manager} aria-label={m.name}
                  onCheckedChange={(v) => run(() => api.put(`/api/v1/projects/${project.id}/milestones/${m.id}`, { name: m.name, description: m.description, dueDate: m.dueDate, status: v ? "DONE" : "OPEN", version: m.version }))} />
                <span className={cn("flex-1", m.status === "DONE" && "text-muted-foreground line-through")}>{m.name}</span>
                <span className="text-muted-foreground">{formatDate(m.dueDate, locale)}</span>
                {manager && <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={() => run(() => api.delete(`/api/v1/projects/${project.id}/milestones/${m.id}`))}><Trash2 className="size-4 text-destructive" /></Button>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function ProjectDetailView({ id }: { id: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const { can } = useSession();
  const [taskId, setTaskId] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const project = useQuery({ queryKey: key("projects", id, "detail"), queryFn: () => api.get<Project>(`/api/v1/projects/${id}`) });
  if (project.isPending) return <TableSkeleton />;
  if (project.error) return <ErrorState error={project.error} onRetry={() => project.refetch()} />;
  const p = project.data;
  return (
    <div>
      <PageHeader title={`${p.code} · ${p.name}`}
        description={`${t("projects.owner")}: ${p.ownerName ?? "—"} · ${t("projects.dueDate")}: ${formatDate(p.dueDate, locale)} · ${t("projects.myRole")}: ${t(`projects.roles.${p.myRole}`)}`}
        actions={<>
          <StatusBadge status={p.status}>{t(`projects.statuses.${p.status}`)}</StatusBadge>
          {p.myRole === "MANAGER" && <Button variant="outline" onClick={() => setEditOpen(true)}><Pencil className="size-4" />{t("projects.edit")}</Button>}
          {can("project:delete") && (
            <ConfirmDialog trigger={<Button variant="outline"><Trash2 className="size-4 text-destructive" />{t("common.delete")}</Button>}
              title={t("common.delete")} description={t("projects.deleteConfirm", { name: p.name })}
              onConfirm={async () => { try { await api.delete(`/api/v1/projects/${id}`); await qc.invalidateQueries({ queryKey: key("projects") }); router.push("/work/projects"); } catch (e) { toast.error(errorMessage(e, tDynamic)); } }} />
          )}
        </>} />
      {p.description && <Card className="mb-4"><CardHeader><CardTitle className="text-sm">{t("org.description")}</CardTitle></CardHeader><CardContent className="whitespace-pre-wrap text-sm">{p.description}</CardContent></Card>}
      <Tabs defaultValue="board">
        <TabsList>
          <TabsTrigger value="board">{t("projects.board")}</TabsTrigger>
          <TabsTrigger value="list">{t("projects.list")}</TabsTrigger>
          <TabsTrigger value="members">{t("projects.members")}</TabsTrigger>
          <TabsTrigger value="milestones">{t("projects.milestones")}</TabsTrigger>
        </TabsList>
        <TabsContent value="board"><KanbanBoard projectId={id} onOpen={setTaskId} /></TabsContent>
        <TabsContent value="list"><TaskList projectId={id} onOpen={setTaskId} /></TabsContent>
        <TabsContent value="members"><MembersTab project={p} /></TabsContent>
        <TabsContent value="milestones"><MilestonesTab project={p} /></TabsContent>
      </Tabs>
      <TaskSheet taskId={taskId} onClose={() => setTaskId(null)} />
      <ProjectDialog project={p} open={editOpen} onOpenChange={setEditOpen} />
    </div>
  );
}

export function MyTasksView() {
  const { t } = useI18n();
  const [taskId, setTaskId] = useState<string | null>(null);
  return (
    <div>
      <PageHeader title={t("tasks.mine")} description={t("tasks.myTasksSubtitle")} />
      <TaskList mine onOpen={setTaskId} />
      <TaskSheet taskId={taskId} onClose={() => setTaskId(null)} />
    </div>
  );
}
