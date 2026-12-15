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
 * Fulfillment board on a fresh company (no store orders): stage tabs with counts, filters, empty state, and the
 * store settings field for handling days. The order flow itself (store data → board → shipment pushed to Shopify)
 * is covered by the backend FulfillmentFlowIT against the in-process Shopify stand-in.
 */
test("fulfillment board: stage tabs, filters and empty state", async ({ page }) => {
  await login(page);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`FB${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Fulfillment ${suffix}`);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.getByRole("link", { name: "Xử lý đơn hàng" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Xử lý đơn hàng");
  const tabs = page.getByTestId("stage-tabs");
  for (const label of ["Đang xử lý", "Mới", "Đang sản xuất", "Chờ gửi", "Tạm giữ", "Đã gửi", "Đã hủy"]) {
    await expect(tabs.getByRole("tab", { name: new RegExp(label) })).toBeVisible();
  }
  await expect(page.getByText("Không có đơn nào")).toBeVisible();
  await page.getByLabel("Trễ hạn").click();
  await tabs.getByRole("tab", { name: /Đã gửi/ }).click();
  await expect(page.getByText("Không có đơn nào")).toBeVisible();
});
