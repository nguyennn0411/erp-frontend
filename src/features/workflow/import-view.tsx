"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileSpreadsheet, Upload } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/page-header";
import { EmptyState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { WfImport, WfImportResult, WfStatus } from "@/types/api";

import { IdSelect } from "../hr/shared";
import { useWfTeam, WfStatusBadge } from "./shared";

const RESULTS: WfImportResult[] = ["CREATE", "ERROR", "SKIP"];
const MAX_SIZE = 5 * 1024 * 1024;
type Source = { name: string; data: Blob };
type People = Record<string, string | null>;

function form({ data, name }: Source, people: People, fingerprint?: string) {
  const f = new FormData();
  f.append("file", data, name);
  f.append("people", JSON.stringify(people));
  if (fingerprint) f.append("fingerprint", fingerprint);
  return f;
}

export function ImportView() {
  const { t, tDynamic } = useI18n();
  const { can } = useSession();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const team = useWfTeam();
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source | null>(null);
  const [people, setPeople] = useState<People>({});
  const [report, setReport] = useState<WfImport | null>(null);
  const [tab, setTab] = useState<WfImportResult>("CREATE");
  const [done, setDone] = useState<WfImport | null>(null);

  const show = (r: WfImport) => {
    setReport(r);
    const count = { CREATE: r.created, ERROR: r.failed, SKIP: r.skipped };
    setTab((now) => (count[now] > 0 ? now : RESULTS.find((x) => count[x] > 0) ?? "CREATE"));
  };
  const preview = useMutation({
    mutationFn: ({ from, who }: { from: Source; who: People }) => api.post<WfImport>("/api/v1/workflow/import/preview", form(from, who)),
    onSuccess: show,
    onError: (e) => { setReport(null); toast.error(errorMessage(e, tDynamic)); },
  });
  const commit = useMutation({
    mutationFn: () => api.post<WfImport>("/api/v1/workflow/import", form(source!, people, report!.fingerprint)),
    onSuccess: (r) => { setDone(r); setReport(null); setSource(null); void qc.invalidateQueries({ queryKey: key("workflow") }); },
    // somebody changed the data meanwhile: show what would happen now
    onError: (e) => { toast.error(errorMessage(e, tDynamic)); if (source) preview.mutate({ from: source, who: people }); },
  });
  const busy = preview.isPending || commit.isPending;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_SIZE) { toast.error(t("errors.FILE_TOO_LARGE")); return; }
    // keep the bytes: what is imported is what was previewed, even when the file is saved again meanwhile
    const next = { name: file.name, data: new Blob([await file.arrayBuffer()]) };
    setSource(next);
    setDone(null);
    setReport(null);
    preview.mutate({ from: next, who: people });
  };
  const assign = (name: string, user: string | null) => {
    const next = { ...people, [name]: user };
    setPeople(next);
    if (source) preview.mutate({ from: source, who: next });
  };

  if (!can("workflow:manage")) return <EmptyState title={t("wf.import.noAccess")} />;
  const options = (team.data?.members ?? []).filter((m) => m.active).map((m) => ({ id: m.userId, label: m.name ?? "" }));
  const rows = report?.rows.filter((r) => r.result === tab) ?? [];
  const counts = report && { CREATE: report.created, ERROR: report.failed, SKIP: report.skipped };
  return (
    <>
      <PageHeader title={t("wf.import.title")} description={t("wf.import.subtitle")} />
      {team.data && options.length === 0 && (
        <Card className="mb-4 flex-row items-start gap-2 p-3 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p>{t("wf.import.noTeam")} <Link className="underline" href="/workflow/team">{t("nav.wfTeam")}</Link></p></Card>
      )}
      <Card className="mb-4 gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <input ref={input} type="file" accept=".xlsx" className="sr-only" tabIndex={-1} aria-label={t("wf.import.choose")} data-testid="import-file"
            onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
          <Button variant={source ? "outline" : "default"} disabled={busy} onClick={() => input.current?.click()}><Upload className="size-4" />{t(source ? "wf.import.another" : "wf.import.choose")}</Button>
          {source && <span className="flex min-w-0 items-center gap-1.5 text-sm"><FileSpreadsheet className="size-4 shrink-0" /><span className="break-all">{source.name}</span>{report && <Badge variant="outline">{report.form}</Badge>}</span>}
        </div>
        <p className="text-sm text-muted-foreground">{t("wf.import.hint")}</p>
      </Card>

      {done && (
        <Card className="gap-2 p-4 text-sm" data-testid="import-done" role="status">
          <p className="font-medium">{t("wf.import.done", { count: done.created })}</p>
          {done.failed > 0 && <p>{t("wf.import.fixLater", { count: done.failed })}</p>}
          <div><Button asChild size="sm" variant="outline"><Link href={done.form === "F01" ? "/workflow/products" : "/workflow/tasks"}>{t(done.form === "F01" ? "nav.wfProducts" : "nav.wfTasks")}</Link></Button></div>
        </Card>
      )}
      {preview.isPending && !report && <TableSkeleton rows={5} />}

      {report && counts && (
        <div className="space-y-4" aria-busy={busy}>
          {report.people.length > 0 && (
            <Card className="gap-3 p-4" data-testid="import-people">
              <div><h2 className="text-sm font-medium">{t("wf.import.people")}</h2><p className="text-sm text-muted-foreground">{t("wf.import.peopleHint")}</p></div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {report.people.map((p) => <IdSelect key={p.name} label={`${p.name} (${t("wf.import.uses", { count: p.rows })})`} value={p.userId} disabled={busy} onChange={(v) => assign(p.name, v)} noneLabel={t("wf.import.unmapped")} options={options} />)}
              </div>
            </Card>
          )}
          <Card className="gap-0 p-0">
            <div className="flex flex-wrap items-center gap-2 border-b p-3">
              <div className="flex flex-wrap gap-1" role="group" aria-label={t("wf.import.result")}>
                {RESULTS.map((r) => <Button key={r} size="sm" variant={tab === r ? "default" : "outline"} aria-pressed={tab === r} data-testid={`import-${r}`} onClick={() => setTab(r)}>{t(`wf.import.results.${r}`)} ({counts[r]})</Button>)}
              </div>
              <Button className="ml-auto" disabled={busy || report.created === 0} onClick={() => commit.mutate()} data-testid="import-commit">{t("wf.import.commit", { count: report.created })}</Button>
            </div>
            {rows.length === 0 ? <p className="p-6 text-center text-sm text-muted-foreground">{t("wf.import.noRows")}</p> : (
              <Table>
                <TableHeader><TableRow><TableHead className="w-16">{t("wf.import.row")}</TableHead><TableHead>{t("wf.import.id")}</TableHead><TableHead>{t("wf.import.content")}</TableHead><TableHead>{t("wf.import.notes")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={`${r.sheet}-${r.row}`} data-testid="import-row">
                      <TableCell className="align-top tabular-nums" title={r.sheet}>{r.row}</TableCell>
                      <TableCell className="align-top"><span className="font-mono text-xs">{r.ref ?? "—"}</span><div className="text-xs text-muted-foreground">{t(`wf.import.types.${r.type}`)}</div></TableCell>
                      <TableCell className="min-w-56 max-w-md align-top whitespace-normal break-words">{r.title ?? "—"}{r.type === "TASK" && r.status && <div className="mt-1"><WfStatusBadge status={r.status as WfStatus} /></div>}</TableCell>
                      <TableCell className="min-w-56 align-top whitespace-normal">
                        <ul className="space-y-0.5">{r.messages.map((m, i) => <li key={i} className={r.result === "ERROR" ? "text-destructive" : "text-muted-foreground"}>{tDynamic(`wf.import.messages.${m.code}`, tDynamic(`errors.${m.code}`, m.code))}{m.detail && `: ${m.detail}`}</li>)}</ul>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
          {report.notImported.length > 0 && <p className="text-sm text-muted-foreground" data-testid="import-left-out">{t("wf.import.leftOut")}: {report.notImported.map((x) => `${x.sheet} (${t("wf.import.uses", { count: x.rows })})`).join(", ")}</p>}
        </div>
      )}
    </>
  );
}
