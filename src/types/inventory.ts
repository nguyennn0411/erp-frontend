/** Phase 4 — catalog, inventory, fulfillment and procurement API types (mirror the backend records). */

export type VariantOption = {
  id: string; productId: string; productName: string; sku: string | null; title: string; unit: string; label: string;
};

export type Category = { id: string; name: string; parentId: string | null; version: number };
export type Brand = { id: string; name: string; version: number };

export type Warehouse = {
  id: string; code: string; name: string; branchId: string | null; address: string | null; status: "ACTIVE" | "INACTIVE";
  allowNegative: boolean; canOperate: boolean; canManage: boolean; version: number;
};

export type Balance = {
  warehouseId: string; warehouseCode: string | null; variantId: string; variantLabel: string | null; sku: string | null;
  unit: string | null; onHand: number; reserved: number; available: number; avgCost: number; value: number;
  reorderPoint: number | null; low: boolean; shopifyQuantity: number | null;
};

export type Valuation = {
  currency: string; totalValue: number; lowStock: number;
  warehouses: { warehouseId: string; warehouseCode: string | null; warehouseName: string | null; skus: number; units: number;
    value: number; lowStock: number }[];
};

export type DocumentType = "RECEIPT" | "ISSUE" | "TRANSFER" | "ADJUSTMENT" | "COUNT";
export type DocumentStatus = "DRAFT" | "POSTED" | "CANCELLED";
export type MovementType = "RECEIPT" | "ISSUE" | "TRANSFER_OUT" | "TRANSFER_IN" | "ADJUSTMENT" | "SALE";

export type StockDocumentRow = {
  id: string; number: string; type: DocumentType; status: DocumentStatus; warehouseId: string; warehouseCode: string | null;
  targetWarehouseId: string | null; targetWarehouseCode: string | null; reason: string | null;
  referenceType: "PURCHASE_ORDER" | "FULFILLMENT" | null; referenceId: string | null; lineCount: number; units: number;
  postedAt: string | null; createdAt: string;
};

export type Movement = {
  id: string; occurredAt: string; type: MovementType; warehouseId: string; warehouseCode: string | null; variantId: string;
  variantLabel: string | null; sku: string | null; quantity: number; unitCost: number; onHandAfter: number; avgCostAfter: number;
  documentId: string | null;
};

export type StockDocumentDetail = {
  document: StockDocumentRow;
  lines: { variantId: string; variantLabel: string | null; sku: string | null; unit: string | null; quantity: number;
    expectedQuantity: number | null; unitCost: number | null; note: string | null }[];
  movements: Movement[];
  canPost: boolean;
};

export type OrderFulfillment = {
  orderId: string; orderName: string; cancelled: boolean; status: "OPEN" | "RESERVED" | "PARTIAL" | "FULFILLED" | "CANCELLED";
  lines: { orderItemId: string; variantId: string | null; title: string; sku: string | null; quantity: number; fulfilled: number;
    reserved: number; reservedWarehouseId: string | null; remaining: number }[];
  fulfillments: { id: string; number: string; warehouseId: string; warehouseCode: string | null; documentId: string;
    trackingCompany: string | null; trackingNumber: string | null; trackingUrl: string | null;
    storeStatus: "NOT_APPLICABLE" | "PENDING" | "SYNCED" | "FAILED"; storeError: string | null; createdAt: string;
    lines: { orderItemId: string; quantity: number }[] }[];
  canOperate: boolean;
};

// ---------------------------------------------------------------- procurement

export type SupplierStatus = "ACTIVE" | "INACTIVE";

export type SupplierRow = {
  id: string; code: string; name: string; email: string | null; phone: string | null; currency: string; status: SupplierStatus;
  paymentTermsDays: number; reviews: number; qualityRating: number | null; deliveryRating: number | null;
};

export type SupplierProfile = {
  code: string; name: string; taxCode: string | null; email: string | null; phone: string | null; address: string | null;
  contactName: string | null; paymentTermsDays: number; currency: string; status: SupplierStatus; notes: string | null;
};

export type SupplierOffer = {
  supplierId: string; supplierCode: string | null; supplierName: string | null; variantId: string; variantLabel: string | null;
  sku: string | null; supplierSku: string | null; unitPrice: number; currency: string; leadTimeDays: number | null;
  minOrderQty: number; version: number;
};

export type SupplierDetail = {
  id: string; profile: SupplierProfile; products: SupplierOffer[];
  reviews: { id: string; purchaseOrderId: string | null; qualityRating: number; deliveryRating: number; comment: string | null;
    reviewerName: string | null; createdAt: string }[];
  qualityRating: number | null; deliveryRating: number | null; version: number;
};

export type RequestStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED" | "ORDERED" | "CANCELLED";

export type PurchaseRequestRow = {
  id: string; number: string; status: RequestStatus; requesterId: string; requesterName: string | null; warehouseId: string;
  warehouseCode: string | null; neededBy: string | null; reason: string | null; lineCount: number; units: number;
  purchaseOrderId: string | null; createdAt: string;
};

export type PurchaseRequestDetail = {
  request: PurchaseRequestRow; departmentId: string | null; departmentName: string | null; submittedAt: string | null;
  decidedBy: string | null; decidedByName: string | null; decidedAt: string | null; decisionNote: string | null;
  lines: { id: string; variantId: string; variantLabel: string | null; sku: string | null; unit: string | null; quantity: number;
    estimatedUnitPrice: number | null; supplierId: string | null; supplierName: string | null; note: string | null }[];
  purchaseOrderNumber: string | null; canEdit: boolean; canDecide: boolean; canOrder: boolean; version: number;
};

export type PoStatus = "DRAFT" | "ORDERED" | "PARTIALLY_RECEIVED" | "RECEIVED" | "COMPLETED" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID";

export type PurchaseOrderRow = {
  id: string; number: string; status: PoStatus; paymentStatus: PaymentStatus; supplierId: string; supplierCode: string | null;
  supplierName: string | null; warehouseId: string; warehouseCode: string | null; currency: string; total: number;
  paidAmount: number; outstanding: number; expectedDate: string | null; orderedAt: string | null; createdAt: string;
};

export type PurchaseOrderDetail = {
  order: PurchaseOrderRow; requestId: string | null; requestNumber: string | null; notes: string | null;
  lines: { id: string; variantId: string; variantLabel: string | null; sku: string | null; unit: string | null; quantity: number;
    receivedQuantity: number; remaining: number; unitPrice: number; lineTotal: number }[];
  receipts: { id: string; stockDocumentId: string; exchangeRate: number; receivedByName: string | null; receivedAt: string }[];
  payments: { id: string; amount: number; paidOn: string; method: string; reference: string | null; note: string | null;
    recordedByName: string | null; createdAt: string }[];
  baseCurrency: string; reviewed: boolean; canEdit: boolean; canReceive: boolean; canPay: boolean; version: number;
};

export type ProcurementDashboard = {
  requestsPendingApproval: number; requestsApproved: number; ordersByStatus: Record<string, number>;
  payables: { currency: string; orders: number; amount: number }[];
  topSuppliers: { supplierId: string; supplierName: string | null; currency: string; orders: number; amount: number }[];
  recentOrders: PurchaseOrderRow[];
};
