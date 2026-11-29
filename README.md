# COMPANY ERP PRO — Frontend

Giao diện web của Company ERP Pro: Next.js 16.4 (App Router, Cache Components), React 19, TypeScript strict, Tailwind CSS 4, shadcn/ui, TanStack Query/Table, React Hook Form + Zod, Recharts. Tiếng Việt mặc định, sáng/tối.

API, hạ tầng (Docker Compose, Caddy, Prometheus, backup) và tài liệu nằm ở repository **erp-backend**, đặt cạnh repo này:

```
<thư mục cha>/
├─ erp-backend/    Spring Boot API, docker-compose.yml, docs/
└─ erp-frontend/   (repo này)
```

## Chạy phát triển (Windows 11)

1. Trong `erp-backend`: tạo `.env` (`scripts\setup-env.ps1`), chạy `docker compose up -d postgres redis` và `scripts\dev-api.ps1` (API ở `http://localhost:8080`).
2. Trong repo này:

```powershell
npm install; $env:ERP_API_URL="http://localhost:8080"; npm run dev
```

Mở `http://localhost:3000`. Mọi request `/api/*` được Next chuyển tiếp tới `ERP_API_URL`; frontend không giữ bí mật nào.

## Kiểm thử

```powershell
npm run typecheck; npm run lint; npm test; npm run build
```

E2E (Playwright, cần stack đang chạy và Super Admin đã đổi mật khẩu khởi tạo):

```powershell
$env:E2E_ADMIN_EMAIL="admin@congty.vn"; $env:E2E_ADMIN_PASSWORD="<mật khẩu hiện tại>"; npx playwright install chromium; npm run test:e2e
```

## Docker

`Dockerfile` build bản standalone (Node 24 alpine, non-root). Thường được build qua `docker compose --profile app up -d --build` trong `erp-backend` (biến `ERP_FRONTEND_DIR` trỏ tới thư mục repo này, mặc định `../erp-frontend`).

## Cấu trúc

`src/app` (route), `src/features` (màn hình theo phân hệ), `src/components` (layout, common, ui), `src/providers` (phiên, công ty đang chọn), `src/lib` (API client, i18n, format), `src/types` (DTO), `e2e` (Playwright).
