import path from "node:path";

import { expect, type Page, test } from "@playwright/test";

const email = process.env.E2E_ADMIN_EMAIL ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? "";
const suffix = Date.now().toString(36).toUpperCase();
const fixture = (name: string) => path.join(__dirname, "fixtures", name);

test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");

/** Calls the API as the person signed in on the page; only for setup. */
async function call<T>(page: Page, company: string, method: string, url: string, body?: unknown): Promise<T> {
  return page.evaluate(async ({ company, method, url, body }) => {
    const token = decodeURIComponent(document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.split("=")[1] ?? "");
    const r = await fetch(url, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": token, "X-Company-Id": company } });
    if (!r.ok) throw new Error(`${method} ${url}: ${r.status} ${await r.text()}`);
    return r.json();
  }, { company, method, url, body });
}

test("import: F01 then F26, names matched to the team, nothing twice", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`IM${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Import ${suffix}`);
  const scoped = page.waitForRequest((r) => r.url().includes("/api/v1/dashboard/summary") && !!r.headers()["x-company-id"]);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  const company = (await scoped).headers()["x-company-id"]!;
  await expect(page).toHaveURL(/\/dashboard$/);

  const roles = await call<{ id: string; code: string }[]>(page, company, "GET", "/api/v1/roles");
  const roleId = roles.find((r) => r.code === "OPERATIONS_STAFF")!.id;
  for (const [name, roleCode, department, right] of [["Lan RnD", "RND", "RND", false], ["Quản lý", "QL", "SYS", true]] as const) {
    const user = `${roleCode.toLowerCase()}-${suffix.toLowerCase()}@example.com`;
    await call(page, company, "POST", "/api/v1/members", { email: user, fullName: name, initialPassword: `Initial-Passw0rd-${suffix}`, roles: [{ roleId }] });
    const members = await call<{ items: { userId: string; email: string }[] }>(page, company, "GET", "/api/v1/members?size=50");
    await call(page, company, "PUT", `/api/v1/workflow/team/${members.items.find((m) => m.email === user)!.userId}`, { roleCode, department, canReview: right, canApprove: right });
  }

  await page.goto("/workflow/import");
  const file = page.getByTestId("import-file");
  const commit = page.getByTestId("import-commit");
  const pick = async (name: string, who: string) => {
    await page.getByRole("combobox", { name }).click();
    await page.getByRole("option", { name: who }).click();
  };

  await file.setInputFiles(fixture("f01.xlsx"));
  // the first workbook after a server start also loads the Excel library
  await expect(commit).toHaveText("Nhập 2 dòng", { timeout: 20_000 });
  await expect(page.getByTestId("import-row").first()).toContainText("R&D còn thiếu: Approved Version, Target Customer, Real Photos Link");
  await pick("R&D", "Lan RnD");
  await expect(page.getByText("Để trống người phụ trách")).toHaveCount(0);
  await commit.click();
  await expect(page.getByTestId("import-done")).toContainText("Đã nhập 2 dòng");

  // the choice made for F01 is kept; "Quản lý" is recognised by itself
  await file.setInputFiles(fixture("f26.xlsx"));
  await expect(page.getByRole("combobox", { name: "Quản lý" })).toContainText("Quản lý");
  await expect(page.getByRole("combobox", { name: "R&D" })).toContainText("Lan RnD");
  await expect(commit).toHaveText("Nhập 2 dòng");
  await expect(page.getByTestId("import-row").nth(1)).toContainText("Tạm chặn đến khi C2 được duyệt");
  await page.getByTestId("import-ERROR").click();
  await expect(page.getByTestId("import-row")).toContainText("Thiếu: Blocker Reason");
  await page.screenshot({ path: test.info().outputPath("import.png"), fullPage: true });
  await commit.click();
  await expect(page.getByTestId("import-done")).toContainText("Đã nhập 2 dòng");
  await expect(page.getByTestId("import-done")).toContainText("Còn 1 dòng lỗi chưa nhập");

  await file.setInputFiles(fixture("f26.xlsx"));
  await expect(commit).toBeDisabled();
  await expect(page.getByTestId("import-SKIP")).toHaveText("Bỏ qua (3)");
  await page.goto("/workflow/tasks");
  await expect(page.getByText("Bổ sung mục C2 còn thiếu")).toBeVisible();
  await expect(page.getByText("Viết nội dung trang sản phẩm")).toBeVisible();
});
