/** Phase 3 (Shopify & Commerce) Vietnamese strings, merged into the main dictionary. */
export const viCommerceNav = {
  stores: "Cửa hàng", syncDashboard: "Đồng bộ", orders: "Đơn hàng", customers: "Khách hàng", products: "Sản phẩm",
};

export const viCommerceErrors = {
  SHOPIFY_NOT_CONFIGURED: "Máy chủ chưa cấu hình ứng dụng Shopify (client id/secret, redirect URI)",
  INVALID_SHOP_DOMAIN: "Tên miền cửa hàng không hợp lệ — dùng dạng ten-shop.myshopify.com",
  SHOP_ALREADY_CONNECTED: "Cửa hàng Shopify này đã được kết nối",
  OAUTH_STATE_INVALID: "Phiên kết nối không hợp lệ hoặc đã dùng. Hãy bắt đầu kết nối lại.",
  OAUTH_HMAC_INVALID: "Chữ ký từ Shopify không hợp lệ",
  OAUTH_EXPIRED: "Phiên kết nối đã hết hạn. Hãy bắt đầu kết nối lại.",
  OAUTH_EXCHANGE_FAILED: "Shopify từ chối cấp quyền truy cập",
  SESSION_REQUIRED: "Bạn cần đăng nhập để hoàn tất kết nối",
  STORE_CODE_TAKEN: "Mã cửa hàng đã tồn tại",
  STORE_CONNECTED: "Hãy ngắt kết nối Shopify trước khi xóa cửa hàng",
  STORE_NOT_CONNECTED: "Cửa hàng chưa kết nối Shopify",
  JOB_NOT_RETRYABLE: "Chỉ chạy lại được job lỗi hoặc đã hủy",
  JOB_ALREADY_PENDING: "Đã có job cùng loại đang chờ",
  CUSTOMER_EMAIL_TAKEN: "Email đã thuộc về khách hàng khác",
  CUSTOMER_REDACTED: "Dữ liệu cá nhân của khách hàng đã bị xóa theo yêu cầu",
  CUSTOMER_SYNCED: "Khách hàng đồng bộ từ cửa hàng không thể xóa, hãy ngừng hoạt động",
  CUSTOMER_IN_USE: "Khách hàng đang được tham chiếu",
};

export const viCommerce = {
  stores: {
    title: "Cửa hàng Shopify", subtitle: "Kết nối nhiều cửa hàng Shopify, đồng bộ sản phẩm, khách hàng, đơn hàng",
    connect: "Kết nối Shopify", reconnect: "Kết nối lại", shopDomain: "Tên miền cửa hàng", shopDomainHint: "vd: ten-shop.myshopify.com",
    storeName: "Tên cửa hàng trong ERP", connectHint: "Bạn sẽ được chuyển sang Shopify để cấp quyền đọc sản phẩm, khách hàng và đơn hàng.",
    notConfigured: "BLOCKED — máy chủ chưa có thông tin ứng dụng Shopify (ERP_SHOPIFY_CLIENT_ID / CLIENT_SECRET / REDIRECT_URI). Không thể kết nối cửa hàng thật cho tới khi cấu hình.",
    statuses: { NOT_CONNECTED: "Chưa kết nối", CONNECTED: "Đã kết nối", DISCONNECTED: "Đã ngắt", ERROR: "Lỗi xác thực" },
    lastSync: "Đồng bộ gần nhất", never: "Chưa đồng bộ", syncNow: "Đồng bộ ngay", fullSync: "Đồng bộ toàn bộ",
    disconnect: "Ngắt kết nối", disconnectConfirm: "Ngắt kết nối {name}? Quyền truy cập Shopify bị thu hồi, dữ liệu đã đồng bộ được giữ lại.",
    empty: "Chưa có cửa hàng", connected: "Đã kết nối cửa hàng. Đồng bộ lần đầu đang chạy nền.", settings: "Cấu hình",
    syncEnabled: "Tự động đồng bộ", syncInterval: "Chu kỳ (phút)", connection: "Kết nối", shopName: "Tên shop", scopes: "Quyền (scopes)",
    apiVersion: "API version", tokenType: "Loại token", expiring: "Offline có hạn + refresh token", nonExpiring: "Offline không hạn",
    tokenExpires: "Access token hết hạn", refreshExpires: "Refresh token hết hạn", connectedAt: "Kết nối lúc", jobs: "Lịch sử đồng bộ",
    webhooks: "Webhook nhận được", analytics: "30 ngày qua", ordersLabel: "Đơn hàng", revenue: "Doanh thu", aov: "Giá trị TB/đơn",
    refundRate: "Tỷ lệ hoàn tiền", retry: "Chạy lại", syncQueued: "Đã xếp lịch đồng bộ", deleteConfirm: "Xóa cửa hàng {name}? Dữ liệu đồng bộ của cửa hàng cũng bị xóa.",
    jobTypes: { FULL_SYNC: "Toàn bộ", INCREMENTAL_SYNC: "Gia tăng", REGISTER_WEBHOOKS: "Đăng ký webhook", WEBHOOK: "Webhook" },
    jobStatuses: { QUEUED: "Chờ", RUNNING: "Đang chạy", SUCCEEDED: "Thành công", FAILED: "Lỗi", CANCELLED: "Đã hủy" },
    triggers: { CONNECT: "Kết nối", SCHEDULE: "Theo lịch", MANUAL: "Thủ công", WEBHOOK: "Webhook", RETRY: "Chạy lại" },
    jobType: "Loại", attempts: "Lần thử", error: "Lỗi", result: "Kết quả", topic: "Topic", received: "Nhận lúc", processed: "Xử lý lúc",
    sourceOfTruth: "Shopify là nguồn dữ liệu gốc cho niêm yết, giá, tồn kho theo cửa hàng, đơn hàng và hồ sơ khách trên Shopify. ERP quản lý danh mục sản phẩm nội bộ, CRM khách hàng và liên kết (theo SKU, email).",
  },
  sync: {
    title: "Bảng điều khiển đồng bộ", subtitle: "Trạng thái kết nối, job 24 giờ qua và lỗi gần đây của các cửa hàng",
    failures: "Lỗi gần đây", noFailures: "Không có job lỗi", jobs24h: "Job 24h",
  },
  orders: {
    title: "Đơn hàng", subtitle: "Đơn hàng đồng bộ từ các cửa hàng (chỉ đọc — Shopify là nguồn gốc)", empty: "Chưa có đơn hàng",
    order: "Đơn", store: "Cửa hàng", customer: "Khách hàng", placedAt: "Ngày đặt", total: "Tổng tiền", refunded: "Hoàn tiền",
    items: "Sản phẩm", financial: "Thanh toán", fulfillment: "Giao hàng", cancelled: "Đã hủy", quantity: "SL", unitPrice: "Đơn giá",
    allStores: "Tất cả cửa hàng", linkedVariant: "Đã liên kết sản phẩm ERP",
  },
  customers: {
    title: "Khách hàng", subtitle: "Khách hàng nội bộ và khách đồng bộ từ Shopify (gộp trùng theo email)", add: "Thêm khách hàng",
    edit: "Sửa khách hàng", empty: "Chưa có khách hàng", source: "Nguồn", sources: { INTERNAL: "Nội bộ", SHOPIFY: "Shopify" },
    statuses: { ACTIVE: "Hoạt động", INACTIVE: "Ngừng", REDACTED: "Đã xóa dữ liệu" }, stores: "Cửa hàng", totalOrders: "Tổng đơn",
    amountSpent: "Đã chi tiêu", notes: "Ghi chú", deleteConfirm: "Xóa khách hàng {name}?", orders: "Đơn hàng gần đây",
  },
  products: {
    title: "Sản phẩm", subtitle: "Danh mục sản phẩm nội bộ, liên kết với niêm yết trên từng cửa hàng (ghép theo SKU)", empty: "Chưa có sản phẩm",
    vendor: "Nhà cung cấp", type: "Loại", variants: "Biến thể", skus: "SKU", stores: "Cửa hàng", listings: "Niêm yết theo cửa hàng",
    price: "Giá bán", inventory: "Tồn (Shopify)", statuses: { ACTIVE: "Đang bán", DRAFT: "Nháp", ARCHIVED: "Lưu trữ" },
    sources: { INTERNAL: "Nội bộ", SHOPIFY: "Shopify" }, deleted: "Đã xóa trên Shopify", edit: "Sửa thông tin nội bộ",
    phase4: "Tạo sản phẩm nội bộ, giá vốn, kho và tồn kho thực tế sẽ có ở Phase 4.",
  },
  dashboardCommerce: { title: "Bán hàng 30 ngày", orders: "Đơn hàng", revenue: "Doanh thu", aov: "TB/đơn", refundRate: "Hoàn tiền" },
};
