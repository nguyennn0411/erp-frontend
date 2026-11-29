"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pencil } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { EmployeeDetail } from "@/types/api";

import { MyAttendanceCard } from "../attendance/attendance-view";
import { EmployeePrivateDialog } from "../employees/employee-form";
import { EmployeeProfile } from "../employees/employees-view";
import { MyKpiView } from "../kpi/kpi-view";
import { MyLeave } from "../leave/leave-view";
import { MyPayslips } from "../payroll/payroll-view";

/** Employee self-service: everything here is the current user's own data, authorized as "self" by the API. */
export function PortalView() {
  const { t } = useI18n();
  const key = useCompanyKey();
  const [contactOpen, setContactOpen] = useState(false);
  const me = useQuery({
    queryKey: key("me", "employee"),
    queryFn: () => api.get<EmployeeDetail>("/api/v1/me/employee"),
    retry: (count, e) => !(e instanceof ApiError && e.code === "NO_EMPLOYEE_PROFILE") && count < 2,
  });
  if (me.isPending) return <TableSkeleton />;
  if (me.error) {
    if (me.error instanceof ApiError && me.error.code === "NO_EMPLOYEE_PROFILE") {
      return (
        <div>
          <PageHeader title={t("portal.title")} description={t("portal.subtitle")} />
          <Card><CardContent className="py-8 text-center text-sm text-muted-foreground" data-testid="portal-not-linked">{t("portal.notLinked")}</CardContent></Card>
        </div>
      );
    }
    return <ErrorState error={me.error} onRetry={() => me.refetch()} />;
  }
  return (
    <div>
      <PageHeader title={t("portal.title")} description={`${me.data.employee.fullName} · ${me.data.employee.code}`} />
      <Tabs defaultValue="attendance">
        <TabsList className="flex-wrap">
          <TabsTrigger value="attendance">{t("portal.attendance")}</TabsTrigger>
          <TabsTrigger value="leave">{t("portal.leave")}</TabsTrigger>
          <TabsTrigger value="payslips">{t("portal.payslips")}</TabsTrigger>
          <TabsTrigger value="kpi">{t("portal.kpi")}</TabsTrigger>
          <TabsTrigger value="profile">{t("portal.profile")}</TabsTrigger>
        </TabsList>
        <TabsContent value="attendance"><MyAttendanceCard /></TabsContent>
        <TabsContent value="leave"><MyLeave /></TabsContent>
        <TabsContent value="payslips"><MyPayslips /></TabsContent>
        <TabsContent value="kpi"><MyKpiView /></TabsContent>
        <TabsContent value="profile">
          <EmployeeProfile detail={me.data} actions={<Button size="sm" variant="outline" onClick={() => setContactOpen(true)}><Pencil className="size-4" />{t("portal.editContact")}</Button>} />
          <EmployeePrivateDialog detail={me.data} open={contactOpen} onOpenChange={setContactOpen} selfContact />
        </TabsContent>
      </Tabs>
    </div>
  );
}
