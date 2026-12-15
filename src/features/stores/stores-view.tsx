"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { AlertTriangle, Link2, Plug, RefreshCw, RotateCcw, Trash2, Unplug } from "lucide-react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { Pagination } from "@/components/common/data-table";
import { TextField } from "@/components/common/form-field";
import { PageHeader } from "@/components/common/page-header";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/common/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useCompanyKey, useSession } from "@/providers/session-provider";
import type { Page, ShopifyStatus, Store, StoreConnection, SyncDashboard, SyncJob, WebhookEventRow } from "@/types/api";

import { formatMoney, StatusBadge } from "../hr/shared";

const CONNECTION_TONE: Record<string, string> = { CONNECTED: "ACTIVE", NOT_CONNECTED: "DRAFT", DISCONNECTED: "INACTIVE", ERROR: "REJECTED" };
const JOB_TONE: Record<string, string> = { QUEUED: "PENDING", RUNNING: "IN_PROGRESS", SUCCEEDED: "DONE", FAILED: "REJECTED", CANCELLED: "INACTIVE" };

export function useShopifyStatus() {
  const key = useCompanyKey();
  return useQuery({ queryKey: key("shopify", "status"), queryFn: () => api.get<ShopifyStatus>("/api/v1/shopify/status"), staleTime: 60_000 });
}

export function useStores() {
  const key = useCompanyKey();
  const { canAnyScope } = useSession();
  return useQuery({ queryKey: key("stores"), queryFn: () => api.get<Store[]>("/api/v1/stores"), enabled: canAnyScope("store:read") });
}

function NotConfiguredBanner() {
  const { t } = useI18n();
  const status = useShopifyStatus();
  if (!status.data || status.data.configured) return null;
  return (
    <div role="status" data-testid="shopify-not-configured" className="mb-4 flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      <AlertTriangle className="size-4 shrink-0 text-amber-600" />{t("stores.notConfigured")}
    </div>
  );
}

export function ConnectDialog({ open, onOpenChange, store }: { open: boolean; onOpenChange: (o: boolean) => void; store?: Store }) {
  const { t, tDynamic } = useI18n();
  const [shop, setShop] = useState(store?.shopDomain ?? "");
  const [name, setName] = useState("");
  const start = useMutation({
    mutationFn: () => api.post<{ authorizeUrl: string }>("/api/v1/shopify/oauth/start", { shopDomain: shop, storeId: store?.id ?? null, storeName: name || null }),
    onSuccess: (r) => { window.location.assign(r.authorizeUrl); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{store ? `${t("stores.reconnect")} — ${store.name}` : t("stores.connect")}</DialogTitle>
          <DialogDescription>{t("stores.connectHint")}</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <TextField id="shop-domain" label={t("stores.shopDomain")} hint={t("stores.shopDomainHint")} value={shop} onChange={(e) => setShop(e.target.value)} />
          {!store && <TextField id="store-name" label={t("stores.storeName")} value={name} onChange={(e) => setName(e.target.value)} />}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button disabled={!shop.trim() || start.isPending} onClick={() => start.mutate()}><Plug className="size-4" />{t("stores.connect")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function StoresView({ error }: { error?: string }) {
  const { t, tDynamic, locale } = useI18n();
  const { can } = useSession();
  const status = useShopifyStatus();
  const stores = useStores();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <PageHeader title={t("stores.title")} description={t("stores.subtitle")}
        actions={can("store:manage") && <Button disabled={status.data?.configured === false} onClick={() => setOpen(true)}><Plug className="size-4" />{t("stores.connect")}</Button>} />
      <NotConfiguredBanner />
      {error && <p role="alert" className="mb-4 rounded-md border border-destructive/40 p-3 text-sm">{tDynamic(`errors.${error}`, error)}</p>}
      {stores.isPending ? <TableSkeleton /> : stores.error ? <ErrorState error={stores.error} onRetry={() => stores.refetch()} />
        : stores.data.length === 0 ? <Card><EmptyState title={t("stores.empty")} /></Card> : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {stores.data.map((s) => (
              <Card key={s.id} data-testid="store-card">
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div>
                    <CardTitle><Link href={`/shopify/stores/${s.id}`} className="hover:underline">{s.name}</Link></CardTitle>
                    <p className="text-xs text-muted-foreground">{s.code} · {s.shopDomain ?? "—"}</p>
                  </div>
                  <StatusBadge status={CONNECTION_TONE[s.connectionStatus]}>{t(`stores.statuses.${s.connectionStatus}`)}</StatusBadge>
                </CardHeader>
                <CardContent className="space-y-1 text-sm">
                  <p>{t("stores.lastSync")}: {s.lastSyncedAt ? formatDateTime(s.lastSyncedAt, locale) : t("stores.never")}</p>
                  {s.lastError && <p className="line-clamp-2 text-xs text-destructive">{s.lastError}</p>}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      <ConnectDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}

function JobsTable({ storeId }: { storeId: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const jobs = useQuery({
    queryKey: key("stores", storeId, "jobs", page),
    queryFn: () => api.get<Page<SyncJob>>(`/api/v1/stores/${storeId}/sync-jobs`, { query: { page, size: 15 } }),
    placeholderData: keepPreviousData,
    refetchInterval: 5000,
  });
  const retry = async (j: SyncJob) => {
    try { await api.post(`/api/v1/sync-jobs/${j.id}/retry`); await qc.invalidateQueries({ queryKey: key("stores", storeId) }); }
    catch (e) { toast.error(errorMessage(e, tDynamic)); }
  };
  if (jobs.isPending) return <TableSkeleton />;
  if (jobs.error) return <ErrorState error={jobs.error} onRetry={() => jobs.refetch()} />;
  return (
    <Card className="gap-0 overflow-x-auto py-0">
      {jobs.data.items.length === 0 ? <EmptyState title={t("common.noData")} /> : (
        <Table>
          <TableHeader><TableRow>
            <TableHead>{t("common.createdAt")}</TableHead><TableHead>{t("stores.jobType")}</TableHead><TableHead>{t("common.status")}</TableHead>
            <TableHead>{t("stores.attempts")}</TableHead><TableHead>{t("stores.result")}</TableHead><TableHead />
          </TableRow></TableHeader>
          <TableBody>
            {jobs.data.items.map((j) => (
              <TableRow key={j.id} data-testid="sync-job-row">
                <TableCell className="whitespace-nowrap">{formatDateTime(j.createdAt, locale)}</TableCell>
                <TableCell>{t(`stores.jobTypes.${j.type}`)} <span className="text-xs text-muted-foreground">({t(`stores.triggers.${j.trigger}`)})</span></TableCell>
                <TableCell><StatusBadge status={JOB_TONE[j.status]}>{t(`stores.jobStatuses.${j.status}`)}</StatusBadge></TableCell>
                <TableCell>{j.attempts}/{j.maxAttempts}</TableCell>
                <TableCell className="max-w-80 text-xs">
                  {j.lastError ? <span className="text-destructive">{j.lastError}</span>
                    : Object.entries(j.stats ?? {}).filter(([, v]) => typeof v !== "object").map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
                </TableCell>
                <TableCell>
                  {(j.status === "FAILED" || j.status === "CANCELLED") && (
                    <Button size="sm" variant="outline" onClick={() => retry(j)}><RotateCcw className="size-4" />{t("stores.retry")}</Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination page={jobs.data.page} totalPages={jobs.data.totalPages} totalElements={jobs.data.totalElements} onPageChange={setPage} />
    </Card>
  );
}

function WebhooksTable({ storeId }: { storeId: string }) {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const [page, setPage] = useState(0);
  const events = useQuery({
    queryKey: key("stores", storeId, "webhooks", page),
    queryFn: () => api.get<Page<WebhookEventRow>>(`/api/v1/stores/${storeId}/webhook-events`, { query: { page, size: 15 } }),
    placeholderData: keepPreviousData,
  });
  if (!events.data) return <TableSkeleton />;
  return (
    <Card className="gap-0 py-0">
      {events.data.items.length === 0 ? <EmptyState title={t("common.noData")} /> : (
        <Table>
          <TableHeader><TableRow><TableHead>{t("stores.topic")}</TableHead><TableHead>{t("common.status")}</TableHead>
            <TableHead>{t("stores.received")}</TableHead><TableHead>{t("stores.processed")}</TableHead></TableRow></TableHeader>
          <TableBody>
            {events.data.items.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="font-mono text-xs">{e.topic}</TableCell>
                <TableCell>{e.status}</TableCell>
                <TableCell>{formatDateTime(e.receivedAt, locale)}</TableCell>
                <TableCell>{e.processedAt ? formatDateTime(e.processedAt, locale) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <Pagination page={events.data.page} totalPages={events.data.totalPages} totalElements={events.data.totalElements} onPageChange={setPage} />
    </Card>
  );
}

function SettingsCard({ store }: { store: Store }) {
  const { t, tDynamic } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const [name, setName] = useState(store.name);
  const [code, setCode] = useState(store.code);
  const [enabled, setEnabled] = useState(store.syncEnabled);
  const [interval, setIntervalMinutes] = useState(String(store.syncIntervalMinutes));
  const [handling, setHandling] = useState(String(store.handlingDays ?? 3));
  const save = useMutation({
    mutationFn: () => api.put(`/api/v1/stores/${store.id}`, { code, name, status: store.status, syncEnabled: enabled, syncIntervalMinutes: Number(interval),
      handlingDays: Number(handling), version: store.version }),
    onSuccess: () => { toast.success(t("common.saved")); void qc.invalidateQueries({ queryKey: key("stores") }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  return (
    <Card>
      <CardHeader><CardTitle>{t("stores.settings")}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField id="st-code" label={t("common.code")} value={code} onChange={(e) => setCode(e.target.value)} />
          <TextField id="st-name" label={t("common.name")} value={name} onChange={(e) => setName(e.target.value)} />
          <TextField id="st-int" type="number" min={5} max={1440} label={t("stores.syncInterval")} value={interval} onChange={(e) => setIntervalMinutes(e.target.value)} />
          <TextField id="st-handling" type="number" min={0} max={60} label={t("storePerms.handlingDays")} value={handling} onChange={(e) => setHandling(e.target.value)} />
          <label className="flex items-center gap-2 self-end pb-2 text-sm"><Checkbox checked={enabled} onCheckedChange={(v) => setEnabled(!!v)} />{t("stores.syncEnabled")}</label>
        </div>
        <Button disabled={save.isPending || !name.trim()} onClick={() => save.mutate()}>{t("common.save")}</Button>
      </CardContent>
    </Card>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-2 py-1 text-sm"><span className="text-muted-foreground">{label}</span><span className="break-all">{value ?? "—"}</span></div>;
}

export function StoreDetailView({ id, connected, error }: { id: string; connected?: boolean; error?: string }) {
  const { t, tDynamic, locale } = useI18n();
  const key = useCompanyKey();
  const qc = useQueryClient();
  const router = useRouter();
  const { can } = useSession();
  const [reconnect, setReconnect] = useState(false);
  const store = useQuery({ queryKey: key("stores", id, "detail"), queryFn: () => api.get<Store>(`/api/v1/stores/${id}`), refetchInterval: 10_000 });
  const connection = useQuery({ queryKey: key("stores", id, "connection"), queryFn: () => api.get<StoreConnection | null>(`/api/v1/stores/${id}/connection`) });
  const dashboard = useQuery({ queryKey: key("sync", "dashboard"), queryFn: () => api.get<SyncDashboard>("/api/v1/sync/dashboard") });
  const sync = useMutation({
    mutationFn: (full: boolean) => api.post(`/api/v1/stores/${id}/sync`, { full }),
    onSuccess: () => { toast.success(t("stores.syncQueued")); void qc.invalidateQueries({ queryKey: key("stores", id) }); },
    onError: (e) => toast.error(errorMessage(e, tDynamic)),
  });
  if (store.isPending) return <TableSkeleton />;
  if (store.error) return <ErrorState error={store.error} onRetry={() => store.refetch()} />;
  const s = store.data;
  const c = connection.data;
  const stats = dashboard.data?.stores.find((r) => r.storeId === id);
  const currency = stats?.currency ?? s.currency ?? "VND";
  const isConnected = s.connectionStatus === "CONNECTED";
  const missing = isConnected ? c?.missingScopes ?? [] : [];
  return (
    <div>
      {missing.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-400 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100" data-testid="missing-scopes">
          <span>{t("storePerms.missing", { scopes: missing.join(", ") })}</span>
          {s.canManage && <Button size="sm" onClick={() => setReconnect(true)}>{t("storePerms.grant")}</Button>}
        </div>
      )}
      <PageHeader title={s.name} description={`${s.code} · ${s.shopDomain ?? c?.shopDomain ?? "—"}`} actions={<>
        <StatusBadge status={CONNECTION_TONE[s.connectionStatus]}>{t(`stores.statuses.${s.connectionStatus}`)}</StatusBadge>
        {isConnected && (
          <>
            <Button variant="outline" disabled={sync.isPending} onClick={() => sync.mutate(false)}><RefreshCw className="size-4" />{t("stores.syncNow")}</Button>
            <Button variant="outline" disabled={sync.isPending} onClick={() => sync.mutate(true)}>{t("stores.fullSync")}</Button>
          </>
        )}
        {s.canManage && !isConnected && <Button onClick={() => setReconnect(true)}><Link2 className="size-4" />{t("stores.reconnect")}</Button>}
        {s.canManage && isConnected && (
          <ConfirmDialog trigger={<Button variant="outline"><Unplug className="size-4 text-destructive" />{t("stores.disconnect")}</Button>}
            title={t("stores.disconnect")} description={t("stores.disconnectConfirm", { name: s.name })}
            onConfirm={async () => {
              try { await api.post(`/api/v1/stores/${id}/disconnect`); await qc.invalidateQueries({ queryKey: key("stores") }); }
              catch (e) { toast.error(errorMessage(e, tDynamic)); }
            }} />
        )}
        {can("store:delete") && !isConnected && (
          <ConfirmDialog trigger={<Button variant="outline"><Trash2 className="size-4 text-destructive" />{t("common.delete")}</Button>}
            title={t("common.delete")} description={t("stores.deleteConfirm", { name: s.name })}
            onConfirm={async () => {
              try { await api.delete(`/api/v1/stores/${id}`); await qc.invalidateQueries({ queryKey: key("stores") }); router.push("/shopify/stores"); }
              catch (e) { toast.error(errorMessage(e, tDynamic)); }
            }} />
        )}
      </>} />
      <NotConfiguredBanner />
      {connected && <p role="status" className="mb-4 rounded-md border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">{t("stores.connected")}</p>}
      {error && <p role="alert" className="mb-4 rounded-md border border-destructive/40 p-3 text-sm">{tDynamic(`errors.${error}`, error)}</p>}
      {s.lastError && <p className="mb-4 rounded-md border border-destructive/40 p-3 text-xs">{s.lastError}</p>}
      <div className="mb-4 grid gap-3 sm:grid-cols-4" data-testid="store-analytics">
        {[
          [t("stores.ordersLabel"), formatNumber(stats?.orders30d ?? 0, locale)],
          [t("stores.revenue"), formatMoney(stats?.revenue30d ?? 0, currency, locale)],
          [t("stores.aov"), formatMoney(stats?.averageOrderValue30d ?? 0, currency, locale)],
          [t("stores.refundRate"), formatPercent(stats?.refundRate30d ?? 0, locale)],
        ].map(([label, value]) => (
          <Card key={label}><CardHeader><CardTitle className="text-sm text-muted-foreground">{label} · {t("stores.analytics")}</CardTitle></CardHeader>
            <CardContent className="text-xl font-semibold">{value}</CardContent></Card>
        ))}
      </div>
      <Tabs defaultValue="jobs">
        <TabsList>
          <TabsTrigger value="jobs">{t("stores.jobs")}</TabsTrigger>
          <TabsTrigger value="connection">{t("stores.connection")}</TabsTrigger>
          <TabsTrigger value="webhooks">{t("stores.webhooks")}</TabsTrigger>
          {can("store:update") && <TabsTrigger value="settings">{t("stores.settings")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="jobs"><JobsTable storeId={id} /></TabsContent>
        <TabsContent value="connection">
          <Card>
            <CardContent>
              {!c ? <p className="text-sm text-muted-foreground">{t("stores.statuses.NOT_CONNECTED")}</p> : (
                <>
                  <Info label={t("stores.shopDomain")} value={c.shopDomain} />
                  <Info label={t("stores.shopName")} value={c.shopName} />
                  <Info label={t("stores.scopes")} value={c.scopes} />
                  <Info label={t("stores.apiVersion")} value={c.apiVersion} />
                  <Info label={t("stores.tokenType")} value={c.connected ? (c.expiringToken ? t("stores.expiring") : t("stores.nonExpiring")) : "—"} />
                  <Info label={t("stores.tokenExpires")} value={c.accessTokenExpiresAt ? formatDateTime(c.accessTokenExpiresAt, locale) : "—"} />
                  <Info label={t("stores.refreshExpires")} value={c.refreshTokenExpiresAt ? formatDateTime(c.refreshTokenExpiresAt, locale) : "—"} />
                  <Info label={t("stores.connectedAt")} value={formatDateTime(c.connectedAt, locale)} />
                  <Info label={t("nav.products")} value={c.productsSyncedAt ? formatDateTime(c.productsSyncedAt, locale) : "—"} />
                  <Info label={t("nav.customers")} value={c.customersSyncedAt ? formatDateTime(c.customersSyncedAt, locale) : "—"} />
                  <Info label={t("nav.orders")} value={c.ordersSyncedAt ? formatDateTime(c.ordersSyncedAt, locale) : "—"} />
                </>
              )}
              <p className="mt-3 text-xs text-muted-foreground">{t("stores.sourceOfTruth")}</p>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="webhooks"><WebhooksTable storeId={id} /></TabsContent>
        {can("store:update") && <TabsContent value="settings"><SettingsCard key={s.version} store={s} /></TabsContent>}
      </Tabs>
      <ConnectDialog open={reconnect} onOpenChange={setReconnect} store={s} />
    </div>
  );
}

export function SyncDashboardView() {
  const { t, locale } = useI18n();
  const key = useCompanyKey();
  const dash = useQuery({ queryKey: key("sync", "dashboard"), queryFn: () => api.get<SyncDashboard>("/api/v1/sync/dashboard"), refetchInterval: 15_000 });
  return (
    <div>
      <PageHeader title={t("sync.title")} description={t("sync.subtitle")} />
      <NotConfiguredBanner />
      {dash.isPending ? <TableSkeleton /> : dash.error ? <ErrorState error={dash.error} onRetry={() => dash.refetch()} /> : (
        <div className="space-y-4">
          <Card className="gap-0 overflow-x-auto py-0">
            {dash.data.stores.length === 0 ? <EmptyState title={t("stores.empty")} /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>{t("orders.store")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead>{t("stores.lastSync")}</TableHead>
                  <TableHead>{t("sync.jobs24h")}</TableHead><TableHead>{t("stores.ordersLabel")}</TableHead><TableHead>{t("stores.revenue")}</TableHead>
                  <TableHead>{t("stores.refundRate")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {dash.data.stores.map((r) => (
                    <TableRow key={r.storeId} data-testid="sync-store-row">
                      <TableCell><Link href={`/shopify/stores/${r.storeId}`} className="font-medium hover:underline">{r.storeName}</Link></TableCell>
                      <TableCell><StatusBadge status={CONNECTION_TONE[r.connectionStatus]}>{t(`stores.statuses.${r.connectionStatus}`)}</StatusBadge></TableCell>
                      <TableCell>{r.lastSyncedAt ? formatDateTime(r.lastSyncedAt, locale) : t("stores.never")}</TableCell>
                      <TableCell className="text-xs">
                        {Object.entries(r.jobsLast24h).map(([k, v]) => `${t(`stores.jobStatuses.${k as keyof typeof JOB_TONE}` as "stores.jobStatuses.QUEUED")}: ${v}`).join(" · ") || "—"}
                      </TableCell>
                      <TableCell>{formatNumber(r.orders30d, locale)}</TableCell>
                      <TableCell>{formatMoney(r.revenue30d, r.currency ?? "VND", locale)}</TableCell>
                      <TableCell>{formatPercent(r.refundRate30d, locale)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader><CardTitle>{t("sync.failures")}</CardTitle></CardHeader>
            <CardContent>
              {dash.data.recentFailures.length === 0 ? <p className="text-sm text-muted-foreground">{t("sync.noFailures")}</p> : (
                <ul className="divide-y text-sm">
                  {dash.data.recentFailures.map((j) => (
                    <li key={j.id} className="py-2"><b>{t(`stores.jobTypes.${j.type}`)}</b> · {formatDateTime(j.createdAt, locale)} — <span className="text-destructive">{j.lastError}</span></li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
