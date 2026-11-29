"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LogIn, LogOut, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { columnHelper, DataTable, Pagination } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { AttendanceRecord, AttendanceSummaryRow, DayOfWeek, Holiday, MyAttendance, Page, WorkSchedule } from "@/types/api";

import { EnumSelect, IdSelect, minutesToHours, monthRange, StatusBadge, formatTime, useEmployeeOptions } from "../hr/shared";

const DAYS: DayOfWeek[] = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

/** Self-service check-in/out card (portal). */
export function MyAttendanceCard() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const range = monthRange();
  const mine = useQuery({
    queryKey: key("me", "attendance", range),
    queryFn: () => api.get<MyAttendance>("/api/v1/me/attendance", { query: range }),
  });
  const act = useMutation({
    mutationFn: (kind: "check-in" | "check-out") => api.post<AttendanceRecord>(`/api/v1/me/attendance/${kind}`),
    onSuccess: (_, kind) => {
      toast.success(kind === "check-in" ? t("attendance.checkedIn") : t("attendance.checkedOut"));
      void qc.invalidateQueries({ queryKey: key("me", "attendance") });
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  if (mine.isPending) return <TableSkeleton rows={3} />;
  if (mine.error) return <ErrorState error={mine.error} onRetry={() => mine.refetch()} />;
  const { today, schedule, records } = mine.data;
  const tz = schedule.timezone;
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>{t("attendance.today")} · {formatDate(mine.data.todayDate, locale)}</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-sm" data-testid="today-attendance">
            <div>{t("attendance.in")}: <b>{formatTime(today?.checkInAt, locale, tz)}</b> · {t("attendance.out")}: <b>{formatTime(today?.checkOutAt, locale, tz)}</b></div>
            <div>{today ? <StatusBadge status={today.status}>{t(`attendance.statuses.${today.status}`)}</StatusBadge> : <span className="text-muted-foreground">{t("attendance.notCheckedIn")}</span>}</div>
            <div className="text-xs text-muted-foreground">{t("attendance.schedule")}: {schedule.workStart.slice(0, 5)}–{schedule.workEnd.slice(0, 5)} ({tz})</div>
          </div>
          <div className="flex gap-2">
            <Button disabled={!!today?.checkInAt || act.isPending} onClick={() => act.mutate("check-in")}><LogIn className="size-4" />{t("attendance.checkIn")}</Button>
            <Button variant="outline" disabled={!today?.checkInAt || !!today?.checkOutAt || act.isPending} onClick={() => act.mutate("check-out")}><LogOut className="size-4" />{t("attendance.checkOut")}</Button>
          </div>
        </CardContent>
      </Card>
      <Card className="gap-0 py-0">
        {records.length === 0 ? <EmptyState title={t("attendance.empty")} /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t("attendance.date")}</TableHead><TableHead>{t("attendance.in")}</TableHead><TableHead>{t("attendance.out")}</TableHead>
              <TableHead>{t("attendance.worked")}</TableHead><TableHead>{t("common.status")}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {records.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{formatDate(r.workDate, locale)}</TableCell>
                  <TableCell>{formatTime(r.checkInAt, locale, tz)}</TableCell>
                  <TableCell>{formatTime(r.checkOutAt, locale, tz)}</TableCell>
                  <TableCell>{minutesToHours(r.workedMinutes)}</TableCell>
                  <TableCell><StatusBadge status={r.status}>{t(`attendance.statuses.${r.status}`)}</StatusBadge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
    </div>
  );
}

function toLocalTime(iso: string | null, tz: string) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: tz, hour12: false }).format(new Date(iso));
}

function ManualDialog({ record, open, onOpenChange, tz }: { record: AttendanceRecord | null; open: boolean; onOpenChange: (o: boolean) => void; tz: string }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const employees = useEmployeeOptions("attendance:create");
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [workDate, setWorkDate] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [status, setStatus] = useState<"AUTO" | AttendanceRecord["status"]>("AUTO");
  const [note, setNote] = useState("");
  const [shownFor, setShownFor] = useState<string | null | undefined>(undefined);
  const marker = open ? (record?.id ?? "new") : undefined;
  if (marker !== shownFor) {
    setShownFor(marker);
    setEmployeeId(record?.employeeId ?? null);
    setWorkDate(record?.workDate ?? new Date().toISOString().slice(0, 10));
    setCheckIn(toLocalTime(record?.checkInAt ?? null, tz));
    setCheckOut(toLocalTime(record?.checkOutAt ?? null, tz));
    setStatus(record ? record.status : "AUTO");
    setNote(record?.note ?? "");
  }
  const save = useMutation({
    mutationFn: () => {
      const body = { employeeId, workDate, checkIn: checkIn || null, checkOut: checkOut || null, status: status === "AUTO" ? null : status, note };
      return record ? api.put(`/api/v1/attendance/${record.id}`, { ...body, version: record.version }) : api.post("/api/v1/attendance", body);
    },
    onSuccess: () => {
      toast.success(t("common.saved"));
      void qc.invalidateQueries({ queryKey: key("attendance") });
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{record ? t("attendance.editManual") : t("attendance.addManual")}</DialogTitle></DialogHeader>
        <FieldGroup>
          <IdSelect id="m-emp" label={t("attendance.employee")} value={employeeId} onChange={setEmployeeId} disabled={!!record}
            options={(employees.data?.items ?? []).map((e) => ({ id: e.id, label: `${e.code} · ${e.fullName}` }))} />
          <TextField id="m-date" type="date" label={t("attendance.date")} value={workDate} disabled={!!record} onChange={(e) => setWorkDate(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <TextField id="m-in" type="time" label={t("attendance.in")} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
            <TextField id="m-out" type="time" label={t("attendance.out")} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
          </div>
          <EnumSelect id="m-status" label={t("common.status")} value={status} values={["AUTO", "PRESENT", "LATE", "ABSENT"] as const}
            labelOf={(s) => (s === "AUTO" ? "Auto" : t(`attendance.statuses.${s}`))} onChange={setStatus} />
          <TextField id="m-note" label={t("attendance.note")} value={note} onChange={(e) => setNote(e.target.value)}
            error={!note.trim() ? t("errors.REASON_REQUIRED") : undefined} />
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={save.isPending || !note.trim() || !employeeId || !workDate} onClick={() => save.mutate()}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const helper = columnHelper<AttendanceRecord>();

function RecordsTab({ range, tz }: { range: { from: string; to: string }; tz: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { canAnyScope } = useSession();
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<AttendanceRecord | null>(null);
  const [open, setOpen] = useState(false);
  const list = useQuery({
    queryKey: key("attendance", "records", range, page),
    queryFn: () => api.get<Page<AttendanceRecord>>("/api/v1/attendance", { query: { ...range, page, size: 20 } }),
    placeholderData: keepPreviousData,
  });
  const columns = useMemo(() => helper.columns([
    helper.accessor("workDate", { header: t("attendance.date"), cell: (c) => formatDate(c.getValue(), locale) }),
    helper.accessor("employeeName", { header: t("attendance.employee"), cell: (c) => `${c.row.original.employeeCode ?? ""} · ${c.getValue() ?? ""}` }),
    helper.accessor("checkInAt", { header: t("attendance.in"), cell: (c) => formatTime(c.getValue(), locale, tz) }),
    helper.accessor("checkOutAt", { header: t("attendance.out"), cell: (c) => formatTime(c.getValue(), locale, tz) }),
    helper.accessor("workedMinutes", { header: t("attendance.worked"), cell: (c) => minutesToHours(c.getValue()) }),
    helper.accessor("status", { header: t("common.status"), cell: (c) => <StatusBadge status={c.getValue()}>{t(`attendance.statuses.${c.getValue()}`)}</StatusBadge> }),
    helper.accessor("source", { header: t("attendance.source"), cell: (c) => <span title={c.row.original.note ?? ""}>{t(`attendance.sources.${c.getValue()}`)}</span> }),
    helper.display({
      id: "actions", header: t("common.actions"),
      cell: ({ row }) => (
        <div className="flex gap-1">
          {canAnyScope("attendance:update") && <Button variant="ghost" size="icon" aria-label={t("common.edit")} onClick={() => { setEditing(row.original); setOpen(true); }}><Pencil className="size-4" /></Button>}
          {canAnyScope("attendance:delete") && (
            <ConfirmDialog trigger={<Button variant="ghost" size="icon" aria-label={t("common.delete")}><Trash2 className="size-4 text-destructive" /></Button>}
              title={t("common.delete")} description={t("attendance.deleteConfirm")}
              onConfirm={async () => {
                try { await api.delete(`/api/v1/attendance/${row.original.id}`); await qc.invalidateQueries({ queryKey: key("attendance") }); }
                catch (e) { toast.error(errorMessage(e, tDynamic)); }
              }} />
          )}
        </div>
      ),
    }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ]), [t, locale, tz]);
  return (
    <Card className="gap-0 py-0">
      {canAnyScope("attendance:create") && (
        <div className="flex justify-end border-b p-3"><Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}><Plus className="size-4" />{t("attendance.addManual")}</Button></div>
      )}
      <DataTable columns={columns} data={list.data?.items} getRowId={(r) => r.id} isLoading={list.isPending} error={list.error}
        onRetry={() => list.refetch()} emptyText={t("attendance.empty")} rowTestId="attendance-row" />
      {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      <ManualDialog record={editing} open={open} onOpenChange={setOpen} tz={tz} />
    </Card>
  );
}

function SummaryTab({ range }: { range: { from: string; to: string } }) {
  const { t } = useI18n();
  const key = useCompanyKey();
  const summary = useQuery({
    queryKey: key("attendance", "summary", range),
    queryFn: () => api.get<AttendanceSummaryRow[]>("/api/v1/attendance/summary", { query: range }),
  });
  if (summary.isPending) return <TableSkeleton />;
  if (summary.error) return <ErrorState error={summary.error} onRetry={() => summary.refetch()} />;
  if (summary.data.length === 0) return <EmptyState title={t("attendance.empty")} />;
  return (
    <Card className="gap-0 py-0">
      <Table>
        <TableHeader><TableRow>
          <TableHead>{t("attendance.employee")}</TableHead><TableHead>{t("attendance.workingDays")}</TableHead>
          <TableHead>{t("attendance.present")}</TableHead><TableHead>{t("attendance.late")}</TableHead>
          <TableHead>{t("attendance.absent")}</TableHead><TableHead>{t("attendance.worked")}</TableHead>
        </TableRow></TableHeader>
        <TableBody>
          {summary.data.map((r) => (
            <TableRow key={r.employeeId}>
              <TableCell>{r.employeeCode} · {r.employeeName}</TableCell><TableCell>{r.workingDays}</TableCell>
              <TableCell>{r.present}</TableCell><TableCell>{r.late}</TableCell><TableCell>{r.absent}</TableCell>
              <TableCell>{minutesToHours(r.workedMinutes)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

function ScheduleTab({ schedule }: { schedule: WorkSchedule }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { can } = useSession();
  const editable = can("attendance:manage");
  const [start, setStart] = useState(schedule.workStart.slice(0, 5));
  const [end, setEnd] = useState(schedule.workEnd.slice(0, 5));
  const [grace, setGrace] = useState(String(schedule.lateGraceMinutes));
  const [days, setDays] = useState<Set<DayOfWeek>>(new Set(schedule.workDays));
  const year = new Date().getFullYear();
  const holidays = useQuery({ queryKey: key("attendance", "holidays", year), queryFn: () => api.get<Holiday[]>("/api/v1/attendance/holidays", { query: { year } }) });
  const [hDate, setHDate] = useState("");
  const [hName, setHName] = useState("");
  const saveSchedule = useMutation({
    mutationFn: () => api.put("/api/v1/attendance/schedule", { workStart: start, workEnd: end, lateGraceMinutes: Number(grace), workDays: [...days], version: schedule.version }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("attendance", "schedule") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  const addHoliday = useMutation({
    mutationFn: () => api.post("/api/v1/attendance/holidays", { date: hDate, name: hName }),
    onSuccess: () => { setHDate(""); setHName(""); void qc.invalidateQueries({ queryKey: key("attendance", "holidays") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>{t("attendance.schedule")}</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <TextField id="s-start" type="time" label={t("attendance.workStart")} value={start} disabled={!editable} onChange={(e) => setStart(e.target.value)} />
            <TextField id="s-end" type="time" label={t("attendance.workEnd")} value={end} disabled={!editable} onChange={(e) => setEnd(e.target.value)} />
            <TextField id="s-grace" type="number" min={0} max={240} label={t("attendance.grace")} value={grace} disabled={!editable} onChange={(e) => setGrace(e.target.value)} />
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">{t("attendance.workDays")}</p>
            <div className="flex flex-wrap gap-3">
              {DAYS.map((d) => (
                <label key={d} className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={days.has(d)} disabled={!editable}
                    onCheckedChange={(v) => setDays((s) => { const n = new Set(s); if (v) n.add(d); else n.delete(d); return n; })} />
                  {t(`attendance.days.${d}`)}
                </label>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("attendance.timezone")}: {schedule.timezone}</p>
          {editable && <Button onClick={() => saveSchedule.mutate()} disabled={saveSchedule.isPending}>{t("common.save")}</Button>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>{t("attendance.holidays")} {year}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {editable && (
            <div className="flex flex-wrap gap-2">
              <Input type="date" value={hDate} onChange={(e) => setHDate(e.target.value)} className="w-40" aria-label={t("attendance.date")} />
              <Input value={hName} onChange={(e) => setHName(e.target.value)} placeholder={t("attendance.holidayName")} className="flex-1" aria-label={t("attendance.holidayName")} />
              <Button disabled={!hDate || !hName.trim() || addHoliday.isPending} onClick={() => addHoliday.mutate()}><Plus className="size-4" />{t("attendance.addHoliday")}</Button>
            </div>
          )}
          {(holidays.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">{t("common.noData")}</p> : (
            <ul className="divide-y text-sm">
              {holidays.data!.map((h) => (
                <li key={h.id} className="flex items-center justify-between py-2">
                  <span>{formatDate(h.date, locale)} — {h.name}</span>
                  {editable && (
                    <Button variant="ghost" size="icon" aria-label={t("common.delete")} onClick={async () => {
                      try { await api.delete(`/api/v1/attendance/holidays/${h.id}`); await qc.invalidateQueries({ queryKey: key("attendance", "holidays") }); }
                      catch (e) { toast.error(errorMessage(e, tDynamic)); }
                    }}><Trash2 className="size-4 text-destructive" /></Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function AttendanceView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const [range, setRange] = useState(monthRange());
  const schedule = useQuery({ queryKey: key("attendance", "schedule"), queryFn: () => api.get<WorkSchedule>("/api/v1/attendance/schedule") });
  return (
    <div>
      <PageHeader title={t("attendance.title")} description={t("attendance.subtitle")} actions={
        <div className="flex items-end gap-2">
          <Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} aria-label={t("attendance.from")} className="w-40" />
          <Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} aria-label={t("attendance.to")} className="w-40" />
        </div>
      } />
      <Tabs defaultValue="records">
        <TabsList>
          <TabsTrigger value="records">{t("attendance.records")}</TabsTrigger>
          <TabsTrigger value="summary">{t("attendance.summary")}</TabsTrigger>
          <TabsTrigger value="schedule">{t("attendance.schedule")}</TabsTrigger>
        </TabsList>
        <TabsContent value="records"><RecordsTab range={range} tz={schedule.data?.timezone ?? "Asia/Ho_Chi_Minh"} /></TabsContent>
        <TabsContent value="summary"><SummaryTab range={range} /></TabsContent>
        <TabsContent value="schedule">{schedule.data ? <ScheduleTab key={schedule.data.version} schedule={schedule.data} /> : <TableSkeleton />}</TabsContent>
      </Tabs>
    </div>
  );
}
