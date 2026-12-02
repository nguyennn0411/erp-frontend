"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, PackageCheck, ShoppingCart, Wallet } from "lucide-react";

import { PageHeader } from "@/components/common/page-header";
import { ErrorState, TableSkeleton } from "@/components/common/states";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { ProcurementDashboard } from "@/types/api";

import { formatMoney, StatusBadge } from "../hr/shared";

function Tile({ label, value, href, icon: Icon }: { label: string; value: string; href?: string; icon: typeof Wallet }) {
  const body = <div className="text-3xl font-semibold tabular-nums">{value}</div>;
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardDescription>{label}</CardDescription>
        <Icon className="size-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>{href ? <Link href={href} className="hover:underline">{body}</Link> : body}</CardContent>
    </Card>
  );
}

export function ProcurementDashboardView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const q = useQuery({ queryKey: key("procurement", "dashboard"), queryFn: () => api.get<ProcurementDashboard>("/api/v1/procurement/dashboard") });
  if (q.error) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const d = q.data;
  const open = d ? (d.ordersByStatus.ORDERED ?? 0) + (d.ordersByStatus.PARTIALLY_RECEIVED ?? 0) : 0;
  return (
    <div>
      <PageHeader title={t("procurement.title")} description={t("procurement.subtitle")} />
      {!d ? <TableSkeleton rows={4} /> : (
        <div className="space-y-4" data-testid="procurement-dashboard">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile icon={ClipboardCheck} label={t("procurement.pendingApproval")} value={formatNumber(d.requestsPendingApproval, locale)} href="/procurement/requests" />
            <Tile icon={ShoppingCart} label={t("procurement.approvedToOrder")} value={formatNumber(d.requestsApproved, locale)} href="/procurement/requests" />
            <Tile icon={PackageCheck} label={t("procurement.openOrders")} value={formatNumber(open, locale)} href="/procurement/orders" />
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>{t("procurement.payables")}</CardDescription><Wallet className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent className="space-y-1">
                {d.payables.length === 0 ? <p className="text-sm text-muted-foreground">{t("procurement.noPayables")}</p>
                  : d.payables.map((p) => <div key={p.currency} className="text-xl font-semibold tabular-nums">{formatMoney(p.amount, p.currency, locale)}</div>)}
                <p className="text-xs text-muted-foreground">{t("procurement.perCurrency")}</p>
              </CardContent>
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle className="text-base">{t("procurement.topSuppliers")}</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableHeader><TableRow><TableHead>{t("purchaseOrders.supplier")}</TableHead><TableHead>{t("purchaseOrders.title")}</TableHead>
                    <TableHead className="text-right">{t("purchaseOrders.total")}</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.topSuppliers.map((s) => (
                      <TableRow key={s.supplierId + s.currency}>
                        <TableCell>{s.supplierName}</TableCell><TableCell className="tabular-nums">{s.orders}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatMoney(s.amount, s.currency, locale)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-base">{t("procurement.recent")}</CardTitle></CardHeader>
              <CardContent>
                <ul className="divide-y text-sm">
                  {d.recentOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                      <Link href={`/procurement/orders?open=${o.id}`} className="font-mono text-xs hover:underline">{o.number}</Link>
                      <span className="flex-1 truncate">{o.supplierName}</span>
                      <StatusBadge status={o.status}>{t(`purchaseOrders.statuses.${o.status}`)}</StatusBadge>
                      <span className="text-xs text-muted-foreground">{formatDateTime(o.createdAt, locale)}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
