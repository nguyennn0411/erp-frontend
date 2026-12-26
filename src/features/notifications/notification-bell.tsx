"use client";

import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { ProductSheet } from "@/features/workflow/products-view";
import { TaskSheet } from "@/features/workflow/task-sheet";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useCompanyKey } from "@/providers/session-provider";
import type { Notice, Page } from "@/types/api";

const URL = "/api/v1/notifications";
const COUNTS = ["overdue", "soon", "check", "receive", "issues"] as const;

function NoticeItem({ notice, onOpen }: { notice: Notice; onOpen: () => void }) {
  const { t, tDynamic, locale } = useI18n();
  const p = notice.params;
  const digest = COUNTS.filter((k) => p[k]).map((k) => t(`notice.counts.${k}`, { count: p[k] })).join(" · ");
  const route = p.from && p.to ? `${tDynamic(`wf.departments.${p.from}`)} → ${tDynamic(`wf.departments.${p.to}`)}` : null;
  const due = notice.kind === "TASK_ASSIGNED" || notice.kind === "TASK_RESCHEDULED" ? t("notice.due", { date: formatDate(p.date, locale) }) : null;
  const sla = p.sla ? t("notice.sla", { sla: tDynamic(`wf.metric.names.${p.sla}`, p.sla), limit: formatNumber(Number(p.limit), locale), unit: tDynamic(`wf.metric.units.${p.unit}`, "") }) : null;
  return (
    <li>
      <button type="button" onClick={onOpen} data-testid="notice" data-read={notice.read} className="flex w-full gap-2 px-3 py-2.5 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none">
        <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", !notice.read && "bg-primary")}>{!notice.read && <span className="sr-only">{t("notice.unread")}</span>}</span>
        <span className="min-w-0 flex-1 space-y-0.5">
          <span className={cn("block", !notice.read && "font-medium")}>{tDynamic(`notice.kinds.${notice.kind}`, t("notice.other"), p)}</span>
          {(p.name || digest) && <span className="block break-words">{digest || [p.name, p.product].filter(Boolean).join(" · ")}</span>}
          {sla && <span className="block break-words text-muted-foreground">{sla}</span>}
          {p.detail && <span className="line-clamp-2 break-words text-muted-foreground">{p.detail}</span>}
          <span className="block text-xs text-muted-foreground">{[route, due, p.person && t("notice.waitsFor", { person: p.person }), p.actor, formatDateTime(notice.createdAt, locale)].filter(Boolean).join(" · ")}</span>
        </span>
      </button>
    </li>
  );
}

/** Mounted once per company (keyed by it), so the count of one company is never compared with that of another. */
export function NotificationBell() {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [task, setTask] = useState<string | null>(null);
  const [product, setProduct] = useState<string | null>(null);

  const count = useQuery({ queryKey: key("notifications", "count"), queryFn: () => api.get<{ count: number }>(`${URL}/unread-count`), refetchInterval: 30_000, refetchOnWindowFocus: true });
  const unread = count.data?.count ?? 0;
  const list = useInfiniteQuery({
    queryKey: key("notifications", "list", unreadOnly), enabled: open, staleTime: 0, initialPageParam: 0,
    queryFn: ({ pageParam }) => api.get<Page<Notice>>(URL, { query: { unread: unreadOnly, page: pageParam, size: 20 } }),
    getNextPageParam: (last) => (last.page + 1 < last.totalPages ? last.page + 1 : undefined),
  });
  // pages shift when something arrives in between; show each notice once
  const items = [...new Map((list.data?.pages ?? []).flatMap((x) => x.items).map((n) => [n.id, n])).values()];

  const refresh = () => void qc.invalidateQueries({ queryKey: key("notifications") });
  const read = useMutation({ mutationFn: (path: string) => api.post(`${URL}${path}`), onSettled: refresh, onError: (e) => toast.error(errorMessage(e, tDynamic)) });

  // something new came in: say so, and refresh the operations screens, which it is about
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!count.data) return;
    const before = seen.current;
    seen.current = count.data.count;
    if (before === null || count.data.count <= before) return;
    toast.info(t("notice.isNew", { count: count.data.count - before }), { action: { label: t("notice.view"), onClick: () => setOpen(true) } });
    void qc.invalidateQueries({ queryKey: key("workflow") });
    void qc.invalidateQueries({ queryKey: key("notifications", "list") });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new count matters
  }, [count.data]);

  const show = (n: Notice) => {
    if (!n.read) read.mutate(`/${n.id}/read`);
    setOpen(false);
    void qc.invalidateQueries({ queryKey: key("workflow") });
    if (n.subjectType === "workflow_task") setTask(n.subjectId);
    else if (n.subjectType === "workflow_product") setProduct(n.subjectId);
    else router.push(n.kind === "TASKS_IMPORTED" ? "/workflow/tasks" : n.kind.startsWith("SLA_") ? "/workflow/metrics" : "/workflow/overview");
  };

  return (
    <>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" className="relative" aria-label={t("notice.open", { count: unread })} data-testid="notification-bell">
            <Bell className="size-4" />
            {unread > 0 && <span aria-hidden data-testid="unread-count" className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-medium text-white tabular-nums">{unread > 99 ? "99+" : unread}</span>}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label={t("notice.title")} className="w-[min(24rem,calc(100vw-1.5rem))] gap-0 p-0">
          <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
            <h2 className="font-medium">{t("notice.title")}</h2>
            <div className="flex items-center gap-2"><Switch id="notice-unread" checked={unreadOnly} onCheckedChange={setUnreadOnly} /><Label htmlFor="notice-unread" className="font-normal">{t("notice.unreadOnly")}</Label></div>
          </div>
          <div className="max-h-[min(28rem,65vh)] overflow-y-auto">
            {list.isPending ? <p className="p-4 text-muted-foreground">{t("common.loading")}</p>
              : list.error ? <p className="p-4">{errorMessage(list.error, tDynamic)}</p>
              : items.length === 0 ? <p className="p-6 text-center text-muted-foreground">{t(unreadOnly ? "notice.emptyUnread" : "notice.empty")}</p>
              : <ul className="divide-y">{items.map((n) => <NoticeItem key={n.id} notice={n} onOpen={() => show(n)} />)}</ul>}
            {list.hasNextPage && <Button variant="ghost" className="w-full rounded-none" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>{t("notice.more")}</Button>}
          </div>
          {unread > 0 && items.length > 0 && <div className="border-t p-1.5"><Button variant="ghost" size="sm" className="w-full" disabled={read.isPending} onClick={() => read.mutate(`/read-all?upTo=${items[0].seq}`)}>{t("notice.readAll")}</Button></div>}
        </PopoverContent>
      </Popover>
      <TaskSheet taskId={task} onClose={() => setTask(null)} onOpen={setTask} />
      <ProductSheet key={product} id={product} onClose={() => setProduct(null)} />
    </>
  );
}
