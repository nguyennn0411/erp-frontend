"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { Pagination } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey } from "@/providers/session-provider";
import type { Page, WfQcLog, WfQueue } from "@/types/api";

import { TaskCard } from "./shared";
import { TaskSheet } from "./task-sheet";

export function QcView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const [all, setAll] = useState(false);
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const queue = useQuery({ queryKey: key("workflow", "queue", all), queryFn: () => api.get<WfQueue>("/api/v1/workflow/queue", { query: { all } }), placeholderData: keepPreviousData });
  const logs = useQuery({ queryKey: key("workflow", "qc-logs", page), queryFn: () => api.get<Page<WfQcLog>>("/api/v1/workflow/qc-logs", { query: { page, size: 20 } }), placeholderData: keepPreviousData });
  return (
    <div>
      <PageHeader title={t("wf.qcTitle")} description={t("wf.qcSubtitle")} actions={
        <div className="flex gap-2" role="group">{[false, true].map((v) => <Button key={String(v)} size="sm" aria-pressed={all === v} variant={all === v ? "default" : "outline"} onClick={() => setAll(v)}>{t(v ? "wf.forAll" : "wf.forMe")}</Button>)}</div>
      } />
      {queue.isPending ? <TableSkeleton /> : queue.error ? <ErrorState error={queue.error} onRetry={() => queue.refetch()} /> : (
        <div className="mb-6 grid gap-3 lg:grid-cols-3">
          {(["toReview", "toApprove", "toReceive"] as const).map((k) => (
            <section key={k} className="rounded-lg bg-muted/40 p-2" aria-label={t(`wf.${k}`)} data-testid={`queue-${k}`}>
              <h2 className="mb-2 flex justify-between px-1 text-sm font-medium"><span>{t(`wf.${k}`)}</span><span className="tabular-nums text-muted-foreground">{queue.data[k].length}</span></h2>
              <div className="space-y-2">{queue.data[k].length === 0 ? <p className="px-1 py-3 text-xs text-muted-foreground">{t("wf.empty")}</p> : queue.data[k].map((x) => <TaskCard key={x.id} task={x} onOpen={setOpen} />)}</div>
            </section>
          ))}
        </div>
      )}
      <h2 className="mb-2 text-sm font-medium">{t("wf.recent")}</h2>
      <Card className="gap-0 py-0">
        {logs.isPending ? <TableSkeleton /> : logs.error ? <ErrorState error={logs.error} /> : logs.data.items.length === 0 ? <EmptyState title={t("wf.noHistory")} /> : (
          <Table>
            <TableHeader><TableRow><TableHead>{t("movements.time")}</TableHead><TableHead>{t("wf.name")}</TableHead><TableHead>{t("wf.version")}</TableHead><TableHead>{t("wf.by")}</TableHead>
              <TableHead>{t("wf.errors")}</TableHead><TableHead>{t("wf.result")}</TableHead><TableHead>{t("wf.comments")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {logs.data.items.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="whitespace-nowrap text-xs">{formatDateTime(l.createdAt, locale)}<div className="text-muted-foreground">{l.number}</div></TableCell>
                  <TableCell><button type="button" className="text-left hover:underline" onClick={() => setOpen(l.taskId)}>{l.taskName}</button><div className="text-xs text-muted-foreground">{l.taskNumber}</div></TableCell>
                  <TableCell>{l.versionRef}</TableCell>
                  <TableCell>{l.reviewerName}<div className="text-xs text-muted-foreground">{t(`wf.levels.${l.level}`)} #{l.attempt}</div></TableCell>
                  <TableCell className="tabular-nums">{l.critical} / {l.major} / {l.minor}</TableCell>
                  <TableCell><Badge variant={l.result === "FAIL" ? "destructive" : "outline"}>{l.decision ? t(`wf.decisions.${l.decision}`) : t(`wf.results.${l.result}`)}</Badge></TableCell>
                  <TableCell className="max-w-xs whitespace-pre-wrap text-sm">{l.comments ?? "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {logs.data && <Pagination page={logs.data.page} totalPages={logs.data.totalPages} totalElements={logs.data.totalElements} onPageChange={setPage} />}
      </Card>
      <TaskSheet taskId={open} onClose={() => setOpen(null)} onOpen={setOpen} />
    </div>
  );
}
