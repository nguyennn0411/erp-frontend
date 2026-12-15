"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Printer, Truck, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { Pagination } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDebounce } from "@/hooks/use-debounce";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { FulfillmentCard, FulfillmentCounts, Page, WorkStage } from "@/types/api";

import { StatusBadge, useMemberOptions } from "../hr/shared";
import { OrderSheet } from "../sales/orders-view";
import { useStores } from "../stores/stores-view";
import { Personalisation, ShipDialog } from "./shared";

const OPEN_STAGES: WorkStage[] = ["NEW", "IN_PRODUCTION", "READY_TO_SHIP", "ON_HOLD"];
const ALL_STAGES: WorkStage[] = [...OPEN_STAGES, "SHIPPED", "CANCELLED"];
const MOVABLE: WorkStage[] = ["NEW", "IN_PRODUCTION", "READY_TO_SHIP", "ON_HOLD"];
const TONE: Record<WorkStage, string> = { NEW: "OPEN", IN_PRODUCTION: "IN_PROGRESS", READY_TO_SHIP: "SUBMITTED", SHIPPED: "COMPLETED",
  ON_HOLD: "ON_HOLD", CANCELLED: "CANCELLED" };

export function BoardView() {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const { user, can } = useSession();
  const stores = useStores();
  const members = useMemberOptions();
  const [tab, setTab] = useState<"OPEN" | WorkStage>("OPEN");
  const [q, setQ] = useState("");
  const [storeId, setStoreId] = useState("ALL");
  const [assignee, setAssignee] = useState<"ALL" | "MINE" | "NONE">("ALL");
  const [overdue, setOverdue] = useState(false);
  const [flagged, setFlagged] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ship, setShip] = useState<FulfillmentCard | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const query = useDebounce(q, 300);
  const canUpdate = can("fulfillment:update");
  const filters = {
    stage: tab === "OPEN" ? undefined : tab, q: query || undefined, storeId: storeId === "ALL" ? undefined : storeId,
    assigneeId: assignee === "MINE" ? user?.id : undefined, unassigned: assignee === "NONE" || undefined,
    overdue: overdue || undefined, flagged: flagged || undefined,
  };
  const counts = useQuery({ queryKey: key("fulfillment", "counts"), queryFn: () => api.get<FulfillmentCounts>("/api/v1/fulfillment/counts") });
  const list = useQuery({
    queryKey: key("fulfillment", "board", { filters, page }),
    queryFn: () => api.get<Page<FulfillmentCard>>("/api/v1/fulfillment/board", { query: { ...filters, page, size: 25 } }),
    placeholderData: keepPreviousData,
  });
  const refresh = () => { void qc.invalidateQueries({ queryKey: key("fulfillment") }); };
  const onError = (e: unknown) => toast.error(errorMessage(e, tDynamic));
  const update = useMutation({
    mutationFn: ({ card, stage, assigneeUserId }: { card: FulfillmentCard; stage?: WorkStage; assigneeUserId?: string | null }) =>
      api.put(`/api/v1/fulfillment/orders/${card.orderId}`, { stage: stage ?? card.stage,
        assigneeUserId: assigneeUserId === undefined ? card.assigneeUserId : assigneeUserId, internalNote: card.internalNote, version: card.version }),
    onSuccess: refresh, onError,
  });
  const bulk = useMutation({
    mutationFn: (body: { stage?: WorkStage; assigneeUserId?: string | null; assign?: boolean }) =>
      api.post("/api/v1/fulfillment/bulk", { orderIds: [...selected], ...body }),
    onSuccess: () => { setSelected(new Set()); refresh(); }, onError,
  });
  const ack = useMutation({ mutationFn: (id: string) => api.post(`/api/v1/fulfillment/orders/${id}/acknowledge`), onSuccess: refresh, onError });
  const printSelected = (kind: "production" | "packing") => {
    const ids = selected.size ? [...selected] : (list.data?.items ?? []).map((c) => c.orderId);
    if (!ids.length) return;
    window.open(`/fulfillment/print?kind=${kind}&ids=${ids.join(",")}`, "_blank", "noopener");
  };
  const items = list.data?.items ?? [];
  const toggle = (id: string) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const memberOptions = (members.data?.items ?? []).map((m) => ({ id: m.userId, label: m.fullName ?? m.email }));
  const c = counts.data;
  return (
    <div>
      <PageHeader title={t("board.title")} description={t("board.subtitle")} actions={
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => printSelected("production")}><Printer className="size-4" />{t("board.printProduction")}</Button>
          <Button variant="outline" onClick={() => printSelected("packing")}><Printer className="size-4" />{t("board.printPacking")}</Button>
        </div>
      } />
      <div className="mb-3 flex flex-wrap gap-2" role="tablist" data-testid="stage-tabs">
        {(["OPEN", ...ALL_STAGES] as const).map((s) => {
          const n = s === "OPEN" ? OPEN_STAGES.reduce((acc, x) => acc + (c?.byStage[x] ?? 0), 0) : c?.byStage[s] ?? 0;
          return (
            <Button key={s} role="tab" aria-selected={tab === s} size="sm" variant={tab === s ? "default" : "outline"} onClick={() => { setTab(s); setPage(0); setSelected(new Set()); }}>
              {s === "OPEN" ? t("board.open") : t(`board.stages.${s}`)} <span className="ml-1 tabular-nums opacity-70">{n}</span>
            </Button>
          );
        })}
        {c && c.overdue > 0 && <Badge variant="destructive" className="self-center">{t("board.overdue")}: {c.overdue}</Badge>}
        {c && c.flagged > 0 && <Badge variant="outline" className="self-center border-amber-500 text-amber-700">{t("board.flagged")}: {c.flagged}</Badge>}
      </div>
      <Card className="gap-0 py-0">
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Input placeholder={t("common.searchPlaceholder")} value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} className="sm:max-w-56" aria-label={t("common.search")} />
          <Select value={storeId} onValueChange={(v) => { setStoreId(v); setPage(0); }}>
            <SelectTrigger className="sm:w-48" aria-label={t("orders.store")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("board.allStores")}</SelectItem>
              {(stores.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={assignee} onValueChange={(v) => { setAssignee(v as typeof assignee); setPage(0); }}>
            <SelectTrigger className="sm:w-40" aria-label={t("board.assignee")}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">{t("common.all")}</SelectItem>
              <SelectItem value="MINE">{t("board.mine")}</SelectItem>
              <SelectItem value="NONE">{t("board.unassigned")}</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-2"><Switch id="b-overdue" checked={overdue} onCheckedChange={(v) => { setOverdue(v); setPage(0); }} />
            <Label htmlFor="b-overdue">{t("board.overdue")}</Label></div>
          <div className="flex items-center gap-2"><Switch id="b-flagged" checked={flagged} onCheckedChange={(v) => { setFlagged(v); setPage(0); }} />
            <Label htmlFor="b-flagged">{t("board.flagged")}</Label></div>
        </div>
        {canUpdate && selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 p-2 text-sm" data-testid="bulk-bar">
            <span>{t("board.selected", { count: selected.size })}</span>
            <Select onValueChange={(v) => bulk.mutate({ stage: v as WorkStage })}>
              <SelectTrigger className="h-8 w-44" aria-label={t("board.moveTo")}><SelectValue placeholder={t("board.moveTo")} /></SelectTrigger>
              <SelectContent>{MOVABLE.map((s) => <SelectItem key={s} value={s}>{t(`board.stages.${s}`)}</SelectItem>)}</SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={() => bulk.mutate({ assign: true, assigneeUserId: user?.id })}><UserCheck className="size-4" />{t("board.assignMe")}</Button>
            {memberOptions.length > 0 && (
              <Select onValueChange={(v) => bulk.mutate({ assign: true, assigneeUserId: v === "__none__" ? null : v })}>
                <SelectTrigger className="h-8 w-44" aria-label={t("board.assignTo")}><SelectValue placeholder={t("board.assignTo")} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">{t("board.unassign")}</SelectItem>
                  {memberOptions.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>
        )}
        {list.isPending ? <TableSkeleton /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} />
          : items.length === 0 ? <EmptyState title={t("board.empty")} /> : (
            <Table>
              <TableHeader><TableRow>
                {canUpdate && <TableHead className="w-8"><Checkbox aria-label="all" checked={items.every((i) => selected.has(i.orderId))}
                  onCheckedChange={(v) => setSelected(v ? new Set(items.map((i) => i.orderId)) : new Set())} /></TableHead>}
                <TableHead>{t("board.order")}</TableHead><TableHead>{t("board.items")}</TableHead><TableHead>{t("board.shipTo")}</TableHead>
                <TableHead>{t("board.due")}</TableHead><TableHead>{t("board.stage")}</TableHead><TableHead>{t("board.assignee")}</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {items.map((card) => (
                  <TableRow key={card.orderId} data-testid="board-row" className="align-top">
                    {canUpdate && <TableCell><Checkbox aria-label={card.orderName} checked={selected.has(card.orderId)} onCheckedChange={() => toggle(card.orderId)} /></TableCell>}
                    <TableCell className="whitespace-nowrap">
                      <button type="button" className="font-medium hover:underline" onClick={() => setOpen(card.orderId)}>{card.orderName}</button>
                      <div className="text-xs text-muted-foreground">{card.storeName}</div>
                      <div className="text-xs text-muted-foreground">{formatDateTime(card.placedAt, locale)}</div>
                      {card.flag && (
                        <div className="mt-1 flex items-center gap-1 text-xs text-amber-700" data-testid="order-flag">
                          <AlertTriangle className="size-3.5" />{t(`board.flags.${card.flag}`)}
                          {canUpdate && <button type="button" className="underline" onClick={() => ack.mutate(card.orderId)}>{t("board.acknowledge")}</button>}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="min-w-56">
                      {card.items.map((i) => (
                        <div key={i.itemId} className="mb-1.5">
                          <div className="text-sm"><b className="tabular-nums">{i.quantity}×</b> {i.title}{i.variantTitle && <span className="text-muted-foreground"> · {i.variantTitle}</span>}</div>
                          <Personalisation attributes={i.attributes} />
                        </div>
                      ))}
                      {card.note && <p className="mt-1 rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">{card.note}</p>}
                    </TableCell>
                    <TableCell className="text-xs">
                      {card.shipping ? <>{card.shipping.name}<div className="text-muted-foreground">{[card.shipping.city, card.shipping.countryCode ?? card.shipping.country].filter(Boolean).join(", ")}</div></> : "—"}
                      {card.shippingMethod && <div className="text-muted-foreground">{card.shippingMethod}</div>}
                    </TableCell>
                    <TableCell className={card.overdue ? "whitespace-nowrap text-xs font-medium text-destructive" : "whitespace-nowrap text-xs"}>
                      {card.dueAt ? formatDateTime(card.dueAt, locale) : "—"}{card.overdue && <div>{t("board.overdue")}</div>}
                    </TableCell>
                    <TableCell>
                      {canUpdate && MOVABLE.includes(card.stage) ? (
                        <Select value={card.stage} onValueChange={(v) => update.mutate({ card, stage: v as WorkStage })}>
                          <SelectTrigger className="h-8 w-40" aria-label={`${t("board.stage")} ${card.orderName}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{MOVABLE.map((s) => <SelectItem key={s} value={s}>{t(`board.stages.${s}`)}</SelectItem>)}</SelectContent>
                        </Select>
                      ) : <StatusBadge status={TONE[card.stage]}>{t(`board.stages.${card.stage}`)}</StatusBadge>}
                    </TableCell>
                    <TableCell className="text-sm">
                      {card.assigneeName ?? <span className="text-muted-foreground">—</span>}
                      {canUpdate && card.stage !== "SHIPPED" && card.stage !== "CANCELLED" && card.assigneeUserId !== user?.id && (
                        <button type="button" className="block text-xs text-primary hover:underline" onClick={() => update.mutate({ card, assigneeUserId: user?.id ?? null })}>{t("board.assignMe")}</button>
                      )}
                    </TableCell>
                    <TableCell>
                      {canUpdate && MOVABLE.includes(card.stage) && (
                        <Button size="sm" onClick={() => setShip(card)} data-testid="ship-card"><Truck className="size-4" />{t("board.ship")}</Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        {list.data && <Pagination page={list.data.page} totalPages={list.data.totalPages} totalElements={list.data.totalElements} onPageChange={setPage} />}
      </Card>
      {ship && <ShipDialog orderId={ship.orderId} orderName={ship.orderName} open={!!ship} onOpenChange={(o) => { if (!o) setShip(null); }} onShipped={refresh} />}
      <OrderSheet orderId={open} onClose={() => setOpen(null)} />
    </div>
  );
}
