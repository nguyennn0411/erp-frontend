"use client";

import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlarmClock, Building, CalendarDays, Clock, FolderKanban, KeyRound, ListTodo, ShieldCheck, Users, Wallet } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState } from "@/components/common/states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { DashboardSummary } from "@/types/api";

function Stat({ label, value, sub, icon: Icon }: { label: string; value: string; sub?: string; icon: typeof Users }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardDescription>{label}</CardDescription>
        <Icon className="size-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold tabular-nums" data-testid={`stat-${label}`}>{value}</div>
        {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

export function DashboardView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const q = useQuery({ queryKey: key("dashboard"), queryFn: () => api.get<DashboardSummary>("/api/v1/dashboard/summary") });

  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;

  const statusData = d
    ? [
        { label: t("common.active"), value: d.members.activeMembers },
        { label: t("common.suspended"), value: d.members.suspendedMembers },
      ]
    : [];

  return (
    <div>
      <PageHeader title={d ? `${t("dashboard.title")} · ${d.companyName}` : t("dashboard.title")} description={t("dashboard.subtitle")} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!d ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)
        ) : (
          <>
            <Stat icon={Users} label={t("dashboard.activeMembers")} value={formatNumber(d.members.activeMembers, locale)}
              sub={t("dashboard.of", { total: d.members.totalMembers })} />
            <Stat icon={Building} label={t("dashboard.branches")} value={formatNumber(d.branches.total, locale)}
              sub={`${d.branches.active} ${t("common.active").toLowerCase()}`} />
            <Stat icon={KeyRound} label={t("dashboard.roles")} value={formatNumber(d.members.roles, locale)} />
            <Stat icon={ShieldCheck} label={t("dashboard.mfaRate")} value={formatPercent(d.mfaAdoptionRate, locale)}
              sub={`${d.members.mfaEnabledMembers}/${d.members.activeMembers}`} />
          </>
        )}
      </div>

      {d && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="dashboard-work">
          <Stat icon={ListTodo} label={t("dashboardHr.myOpenTasks")} value={formatNumber(d.work.myOpenTasks, locale)} />
          <Stat icon={AlarmClock} label={t("dashboardHr.myOverdue")} value={formatNumber(d.work.myOverdueTasks, locale)} />
          <Stat icon={FolderKanban} label={t("dashboardHr.activeProjects")} value={formatNumber(d.work.activeProjects, locale)} />
          {d.hr && (
            <Stat icon={Users} label={t("dashboardHr.employees")} value={formatNumber(d.hr.employees.employed, locale)}
              sub={`${t("dashboardHr.probation")}: ${d.hr.employees.probation}`} />
          )}
          {d.hr?.pendingLeaveRequests != null && <Stat icon={CalendarDays} label={t("dashboardHr.pendingLeave")} value={formatNumber(d.hr.pendingLeaveRequests, locale)} />}
          {d.hr?.checkedInToday != null && <Stat icon={Clock} label={t("dashboardHr.checkedIn")} value={formatNumber(d.hr.checkedInToday, locale)} />}
          {d.payrollAwaitingApproval != null && <Stat icon={Wallet} label={t("dashboardHr.payrollPending")} value={formatNumber(d.payrollAwaitingApproval, locale)} />}
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.membersByStatus")}</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {d && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                  <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" />
                  <Tooltip cursor={{ fill: "var(--muted)" }}
                    contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} />
                  <Bar dataKey="value" name={t("members.title")} fill="var(--chart-2)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.security")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {d && (
              <>
                <div className="h-3 w-full overflow-hidden rounded-full bg-muted" role="meter" aria-valuemin={0} aria-valuemax={100}
                  aria-valuenow={Math.round(d.mfaAdoptionRate * 100)} aria-label={t("dashboard.mfaRate")}>
                  <div className="h-full rounded-full bg-[var(--chart-2)]" style={{ width: `${d.mfaAdoptionRate * 100}%` }} />
                </div>
                <div className="flex justify-between text-sm">
                  <span>{t("dashboard.mfaOn")}: <b className="tabular-nums">{d.members.mfaEnabledMembers}</b></span>
                  <span className="text-muted-foreground">{t("dashboard.mfaOffLabel")}: {d.members.activeMembers - d.members.mfaEnabledMembers}</span>
                </div>
              </>
            )}
            <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
              <p className="mb-1 font-medium text-foreground">{t("dashboard.upcoming")}</p>
              {t("dashboard.upcomingText")}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("dashboard.recent")}</CardTitle>
          </CardHeader>
          <CardContent>
            {d && d.recentActivity.length === 0 && <p className="text-sm text-muted-foreground">{t("dashboard.noActivity")}</p>}
            <ul className="space-y-3">
              {d?.recentActivity.map((a) => (
                <li key={a.id} className="text-sm">
                  <div className="truncate">{a.summary ?? a.action}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {a.actorEmail ?? "system"} · {formatDateTime(a.createdAt, locale)}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
