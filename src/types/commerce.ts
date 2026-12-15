/** Phase 3 DTOs (stores, Shopify sync, products, customers, orders) mirrored from the API. */

export type ConnectionStatus = "NOT_CONNECTED" | "CONNECTED" | "DISCONNECTED" | "ERROR";

export type Store = {
  id: string; code: string; name: string; platform: "SHOPIFY"; shopDomain: string | null; status: "ACTIVE" | "INACTIVE";
  connectionStatus: ConnectionStatus; currency: string | null; timezone: string | null; syncEnabled: boolean;
  syncIntervalMinutes: number; lastSyncedAt: string | null; lastError: string | null; handlingDays: number; canManage: boolean; version: number;
  createdAt: string;
};

export type ShopifyStatus = { configured: boolean; apiVersion: string; scopes: string; webhooksEnabled: boolean; jobsEnabled: boolean };

export type StoreConnection = {
  storeId: string; shopDomain: string; shopName: string | null; scopes: string; apiVersion: string; connected: boolean;
  expiringToken: boolean; accessTokenExpiresAt: string | null; refreshTokenExpiresAt: string | null; connectedAt: string;
  productsSyncedAt: string | null; customersSyncedAt: string | null; ordersSyncedAt: string | null; missingScopes: string[];
};

export type JobStatus = "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
export type SyncJob = {
  id: string; type: "FULL_SYNC" | "INCREMENTAL_SYNC" | "REGISTER_WEBHOOKS" | "WEBHOOK"; status: JobStatus;
  trigger: "CONNECT" | "SCHEDULE" | "MANUAL" | "WEBHOOK" | "RETRY"; attempts: number; maxAttempts: number; runAfter: string;
  startedAt: string | null; finishedAt: string | null; lastError: string | null; stats: Record<string, unknown>; createdAt: string;
};

export type WebhookEventRow = {
  id: string; topic: string; status: "RECEIVED" | "PROCESSED" | "IGNORED" | "FAILED"; resourceGid: string | null;
  triggeredAt: string | null; receivedAt: string; processedAt: string | null;
};

export type StoreSyncRow = {
  storeId: string; storeName: string; connectionStatus: ConnectionStatus; lastSyncedAt: string | null; syncEnabled: boolean;
  jobsLast24h: Partial<Record<JobStatus, number>>; currency: string | null; orders30d: number; revenue30d: number;
  averageOrderValue30d: number; refundRate30d: number;
};

export type SyncDashboard = { stores: StoreSyncRow[]; recentFailures: SyncJob[]; generatedAt: string };

export type StoreSales = {
  storeId: string; currency: string; orders: number; revenue: number; refunded: number; refundedOrders: number;
  averageOrderValue: number; refundRate: number;
};

export type OrderRow = {
  id: string; storeId: string; storeName: string | null; name: string; customerId: string | null; customerName: string | null;
  email: string | null; financialStatus: string | null; fulfillmentStatus: string | null; currency: string; totalPrice: number;
  totalRefunded: number; itemCount: number; placedAt: string; cancelledAt: string | null;
};

export type Attribute = { key: string; value: string | null };

export type ShippingAddress = {
  name: string | null; company: string | null; phone: string | null; address1: string | null; address2: string | null; city: string | null;
  province: string | null; zip: string | null; country: string | null; countryCode: string | null;
};

export type OrderDetail = {
  order: OrderRow; externalId: string; closedAt: string | null; externalUpdatedAt: string | null;
  items: { id: string; title: string; variantTitle: string | null; sku: string | null; quantity: number; currentQuantity: number;
    unitPrice: number; variantId: string | null; attributes: Attribute[] }[];
  note: string | null; shipping: ShippingAddress | null; shippingMethod: string | null;
  work: { stage: WorkStage; dueAt: string | null; assigneeUserId: string | null; flag: WorkFlag | null } | null;
};

export type WorkStage = "NEW" | "IN_PRODUCTION" | "READY_TO_SHIP" | "SHIPPED" | "ON_HOLD" | "CANCELLED";
export type WorkFlag = "CANCELLED_AFTER_START" | "CHANGED_AFTER_START";

export type FulfillmentCard = {
  orderId: string; orderName: string; storeId: string; storeName: string | null; placedAt: string; dueAt: string | null; overdue: boolean;
  stage: WorkStage; flag: WorkFlag | null; assigneeUserId: string | null; assigneeName: string | null; financialStatus: string | null;
  storeFulfillmentStatus: string | null; email: string | null; shipping: ShippingAddress | null; shippingMethod: string | null;
  note: string | null; internalNote: string | null;
  items: { itemId: string; title: string; variantTitle: string | null; sku: string | null; quantity: number; attributes: Attribute[] }[];
  version: number;
};

export type FulfillmentCounts = { byStage: Record<WorkStage, number>; overdue: number; flagged: number };

export type CustomerRow = {
  id: string; fullName: string; email: string | null; phone: string | null; source: "INTERNAL" | "SHOPIFY";
  status: "ACTIVE" | "INACTIVE" | "REDACTED"; notes: string | null; totalOrders: number; version: number; createdAt: string; updatedAt: string;
  stores: { storeId: string; storeName: string | null; externalId: string; ordersCount: number; amountSpent: number;
    currency: string | null; redacted: boolean }[];
};

export type ProductRow = {
  id: string; name: string; vendor: string | null; productType: string | null; status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  source: "INTERNAL" | "SHOPIFY"; variantCount: number; skus: string[]; storeCount: number; categoryName: string | null;
  brandName: string | null; updatedAt: string;
};

export type ProductDetail = {
  id: string; name: string; description: string | null; vendor: string | null; productType: string | null;
  status: ProductRow["status"]; source: ProductRow["source"]; version: number; createdAt: string; updatedAt: string;
  categoryId: string | null; categoryName: string | null; brandId: string | null; brandName: string | null;
  variants: { id: string; sku: string | null; title: string; barcode: string | null; unit: string; version: number;
    listings: { storeId: string; storeName: string | null; externalId: string; title: string; price: number; currency: string | null;
      inventoryQuantity: number | null; deleted: boolean }[] }[];
  listings: { storeId: string; storeName: string | null; externalId: string; handle: string | null; title: string; status: string;
    externalUpdatedAt: string | null; deleted: boolean }[];
};
