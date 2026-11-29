"use client";

import { useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { columnHelper, DataTable, Pagination, sortParam, type SortState } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { AuditEntry, Page } from "@/types/api";

const helper = columnHelper<AuditEntry>();

/** Converts a yyyy-mm-dd date input (local day) to an ISO instant. */
function dayToIso(day: string, endOfDay: boolean) {
  if (!day) return undefined;
  const d = new Date(`${day}T00:00:00`);
  if (endOfDay) d.setDate(d.getDate() + 1);
  return d.toISOString();
}

export function AuditView() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const { can } = useSession();
  const [action, setAction] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<SortState>({ field: "createdAt", dir: "desc" });
  const debouncedAction = useDebounce(action, 300);
  const filter = { action: debouncedAction, from: dayToIso(from, false), to: dayToIso(to, true) };

  const list = useQuery({
    queryKey: key("audit", { ...filter, page, sort }),
    queryFn: () => api.get<Page<AuditEntry>>("/api/v1/audit-logs", { query: { ...filter, page, size: 25, sort: sortParam(sort) } }),
    placeholderData: keepPreviousData,
  });

  const exportCsv = async () => {
    try {
      await api.download("/api/v1/audit-logs/export", filter, `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`);
    } catch (e) {
      toast.error(errorMessage(e, tDynamic));
    }
  };

  const columns = useMemo(() => helper.columns([
    helper.accessor("createdAt", { header: t("audit.time"), cell: (c) => <span className="whitespace-nowrap">{formatDateTime(c.getValue(), locale)}</span> }),
    helper.accessor("action", { header: t("audit.action"), cell: (c) => <Badge variant="outline" className="font-mono text-xs">{c.getValue()}</Badge> }),
    helper.accessor("summary", { header: t("audit.summary"), cell: (c) => <span className="line-clamp-2 max-w-md">{c.getValue() ?? "—"}</span> }),
    helper.accessor("actorEmail", { header: t("audit.actor"), cell: (c) => c.getValue() ?? "system" }),
    helper.accessor("ipAddress", { header: t("audit.ip"), cell: (c) => <span className="font-mono text-xs">{c.getValue() ?? "—"}</span> }),
  ]), [t, locale]);

  return (
    <div>
      <PageHeader title={t("audit.title")} description={t("audit.subtitle")}
        actions={can("audit:export") && <Button variant="outline" onClick={() => void exportCsv()}><Download className="size-4" />{t("common.export")}</Button>} />
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <Input placeholder={t("audit.actionFilter")} value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} className="sm:max-w-xs" aria-label={t("audit.action")} />
          <label className="flex items-center gap-2 text-sm text-muted-foreground">{t("audit.from")}
            <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(0); }} className="w-40" />
          </label>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">{t("audit.to")}
            <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(0); }} className="w-40" />
          </label>
        </div>
        <DataTable columns={columns} data={list.data?.items} getRowId={(a) => a.id} isLoading={list.isPending} error={list.error}
          onRetry={() => list.refetch()} emptyText={t("audit.empty")} sortable={["createdAt", "action"]} sort={sort} onSortChange={setSort}
          rowTestId="audit-row" />
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
    </div>
  );
}
