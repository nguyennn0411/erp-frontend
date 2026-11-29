import { expect, test, type Page } from "@playwright/test";

const email = process.env.E2E_ADMIN_EMAIL ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? "";
const suffix = Date.now().toString(36).toUpperCase();

test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/**
 * Commerce screens on a fresh company. Connecting a real Shopify shop is BLOCKED in this environment (no app
 * credentials / development store): the UI must say so instead of offering a broken connect flow. The connect,
 * sync and webhook flows are covered by the backend ShopifyIT against an in-process Shopify stand-in.
 */
test("commerce screens: Shopify not configured is reported, CRM customer CRUD, orders/products empty states", async ({ page }) => {
  await login(page);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`P3${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Phase 3 ${suffix}`);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto("/shopify/stores");
  const status = await page.request.get("/api/v1/shopify/status");
  const configured = (await status.json()).configured as boolean;
  if (configured) {
    await expect(page.getByRole("button", { name: "Kết nối Shopify" })).toBeEnabled();
  } else {
    await expect(page.getByTestId("shopify-not-configured")).toContainText("BLOCKED");
    await expect(page.getByRole("button", { name: "Kết nối Shopify" })).toBeDisabled();
  }
  await expect(page.getByText("Chưa có cửa hàng")).toBeVisible();

  await page.goto("/shopify/sync");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bảng điều khiển đồng bộ");

  await page.goto("/sales/orders");
  await expect(page.getByText("Chưa có đơn hàng")).toBeVisible();
  await page.goto("/inventory/products");
  await expect(page.getByText("Chưa có sản phẩm")).toBeVisible();

  // internal CRM customer; duplicate email is rejected
  await page.goto("/crm/customers");
  await page.getByRole("button", { name: "Thêm khách hàng" }).click();
  await page.getByLabel("Họ và tên").fill(`Khách E2E ${suffix}`);
  await page.getByLabel("Email").fill(`khach-${suffix.toLowerCase()}@example.com`);
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("customer-row")).toContainText(`Khách E2E ${suffix}`);
  await page.getByRole("button", { name: "Thêm khách hàng" }).click();
  await page.getByLabel("Họ và tên").fill("Trùng email");
  await page.getByLabel("Email").fill(`khach-${suffix.toLowerCase()}@example.com`);
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByText("Email đã thuộc về khách hàng khác")).toBeVisible();
});
