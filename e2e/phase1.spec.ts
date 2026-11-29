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

test("protected pages redirect anonymous users to login", async ({ page }) => {
  await page.goto("/admin/members");
  await expect(page).toHaveURL(/\/login$/);
});

test("wrong password shows a localized error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(`nobody-${suffix}@erp.local`);
  await page.getByLabel("Mật khẩu").fill("Wrong-passw0rd-123");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.locator("main, body").getByText("Email hoặc mật khẩu không đúng")).toBeVisible();
});

test("company admin flow: create company, branch, search, switch company without data leak, logout", async ({ page }) => {
  await login(page);

  // Create a fresh company (super admin) -> becomes owner and active company
  const companyName = `E2E Công ty ${suffix}`;
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`E2E${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(companyName);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("company-switcher")).toContainText(companyName);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(companyName);

  // Create a branch
  await page.goto("/company/branches");
  await page.getByRole("button", { name: "Thêm chi nhánh" }).click();
  await page.getByLabel("Mã", { exact: true }).fill("SG");
  await page.getByLabel("Tên", { exact: true }).fill(`Chi nhánh Sài Gòn ${suffix}`);
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("branch-row")).toHaveCount(1);
  await expect(page.getByTestId("branch-row")).toContainText(`Chi nhánh Sài Gòn ${suffix}`);

  // Global search (Ctrl+K) finds it through the real API
  await page.keyboard.press("Control+k");
  await page.getByPlaceholder("Tìm thành viên, chi nhánh, vai trò, trang…").fill(`Sài Gòn ${suffix}`);
  await expect(page.getByRole("option", { name: new RegExp(`Sài Gòn ${suffix}`) })).toBeVisible();
  await page.keyboard.press("Escape");

  // Audit trail recorded the branch creation
  await page.goto("/admin/audit-logs");
  await expect(page.getByTestId("audit-row").first()).toContainText("branch.created");

  // Switch to another company: the branch of the E2E company must not be visible
  await page.getByTestId("company-switcher").click();
  const other = page.getByRole("menuitem").filter({ hasNotText: companyName }).first();
  test.skip((await other.count()) === 0, "needs at least one other company");
  await other.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/company/branches");
  await expect(page.getByText(`Chi nhánh Sài Gòn ${suffix}`)).toHaveCount(0);

  // Logout ends the session server-side
  await page.getByTestId("user-menu").click();
  await page.getByTestId("logout").click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
