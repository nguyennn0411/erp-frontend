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

async function choose(page: Page, scope: Page | ReturnType<Page["getByRole"]>, label: string, option: string | RegExp) {
  await scope.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option }).first().click();
}

async function pickVariant(page: Page, scope: ReturnType<Page["getByRole"]>, sku: string, index = 0) {
  await scope.getByRole("button", { name: "Chọn sản phẩm…" }).nth(index).click();
  await page.getByLabel("Tìm theo SKU, tên, mã vạch").fill(sku);
  await page.getByRole("option", { name: new RegExp(sku) }).click();
}

/**
 * Flow 10 (goods in / out) and the purchasing path through the UI on a fresh company: warehouse, internal product with
 * SKU, goods receipt, stock and ledger, supplier with a price list, purchase request submit, purchase order placed,
 * received into stock and paid in full → completed. Approval of a request by a second person (segregation of duties)
 * is covered by the backend InventoryProcurementIT.
 */
test("inventory and procurement: warehouse, product, receipt, stock, supplier, PR, PO receive and pay", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`P4${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Phase 4 ${suffix}`);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  // warehouse
  await page.goto("/inventory/warehouses");
  await page.getByTestId("create-warehouse").click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mã", { exact: true }).fill("KHO-HN");
  await dialog.getByLabel("Tên", { exact: true }).fill("Kho Hà Nội");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("warehouse-row")).toContainText("KHO-HN");

  // internal product with a SKU
  const sku = `E2E-${suffix}`;
  await page.goto("/inventory/products");
  await page.getByTestId("create-product").click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Tên", { exact: true }).fill(`Bình giữ nhiệt ${suffix}`);
  await dialog.getByPlaceholder("SKU").fill(sku);
  await dialog.getByTestId("save-product").click();
  await expect(page.getByRole("heading", { name: `Bình giữ nhiệt ${suffix}` })).toBeVisible();
  await page.keyboard.press("Escape");

  // goods receipt: 10 units at 120,000
  await page.goto("/inventory/documents");
  await page.getByTestId("new-document").click();
  dialog = page.getByRole("dialog");
  await choose(page, dialog, "Kho", /KHO-HN/);
  await pickVariant(page, dialog, sku);
  await dialog.getByRole("textbox", { name: "Số lượng" }).fill("10");
  await dialog.getByRole("textbox", { name: "Đơn giá vốn" }).fill("120000");
  await dialog.getByTestId("post-document").click();
  await expect(page.getByText(/Đã ghi sổ GRN-/).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("document-row").first()).toContainText("Nhập kho");

  // stock and ledger
  await page.goto("/inventory/stock");
  const row = page.getByTestId("balance-row").filter({ hasText: sku });
  await expect(row).toContainText("KHO-HN");
  await expect(row.getByTestId("available")).toHaveText("10");
  await page.goto("/inventory/movements");
  await expect(page.getByTestId("movement-row").first()).toContainText("+10");

  // supplier with a price list
  await page.goto("/procurement/suppliers");
  await page.getByTestId("create-supplier").click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mã", { exact: true }).fill(`NCC${suffix}`.slice(0, 30));
  await dialog.getByLabel("Tên", { exact: true }).fill(`Nhà cung cấp ${suffix}`);
  await dialog.getByTestId("save-supplier").click();
  await expect(page.getByRole("heading", { name: new RegExp(`Nhà cung cấp ${suffix}`) })).toBeVisible();
  const sheet = page.getByRole("dialog");
  await pickVariant(page, sheet, sku);
  await sheet.getByRole("textbox", { name: "Đơn giá" }).fill("100000");
  await sheet.getByRole("button", { name: "Thêm / cập nhật giá" }).click();
  await expect(sheet.getByRole("row").filter({ hasText: sku })).toContainText("100.000");
  await page.keyboard.press("Escape");

  // purchase request: create and submit
  await page.goto("/procurement/requests");
  await page.getByTestId("create-request").click();
  dialog = page.getByRole("dialog");
  await choose(page, dialog, "Kho nhận", /KHO-HN/);
  await dialog.getByLabel("Lý do").fill("Bổ sung hàng bán");
  await pickVariant(page, dialog, sku);
  await dialog.getByRole("textbox", { name: "Số lượng" }).fill("5");
  await dialog.getByTestId("save-request").click();
  await page.getByTestId("submit-request").click();
  await expect(page.getByRole("dialog").getByText("Chờ duyệt")).toBeVisible();
  await page.keyboard.press("Escape");

  // purchase order: price suggested from the supplier price list, placed, received, paid
  await page.goto("/procurement/orders");
  await page.getByTestId("create-po").click();
  dialog = page.getByRole("dialog");
  await choose(page, dialog, "Nhà cung cấp", new RegExp(`Nhà cung cấp ${suffix}`));
  await choose(page, dialog, "Kho nhận", /KHO-HN/);
  await pickVariant(page, dialog, sku);
  await dialog.getByRole("textbox", { name: "Số lượng" }).fill("10");
  await expect(dialog.getByRole("textbox", { name: /Đơn giá/ })).toHaveValue("100000");
  await dialog.getByTestId("save-po").click();
  const po = page.getByRole("dialog");
  await po.getByTestId("place-po").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Xác nhận" }).click();
  await expect(po.getByText("Đã đặt")).toBeVisible();
  await po.getByTestId("receive-po").click();
  await expect(po.getByText("Đã nhận đủ")).toBeVisible();
  await po.getByLabel(/Số tiền/).fill("1000000");
  await po.getByTestId("pay-po").click();
  await expect(po.getByText("Hoàn tất")).toBeVisible();
  await expect(po.getByText("Đã trả đủ")).toBeVisible();
  await page.keyboard.press("Escape");

  // receiving moved the average cost: (10 × 120,000 + 10 × 100,000) / 20 = 110,000
  await page.goto("/inventory/stock");
  const after = page.getByTestId("balance-row").filter({ hasText: sku });
  await expect(after.getByTestId("available")).toHaveText("20");
  await expect(after).toContainText("110.000");

  await page.goto("/procurement");
  await expect(page.getByTestId("procurement-dashboard")).toContainText(`Nhà cung cấp ${suffix}`);
});
