import { expect, type Page, test } from "@playwright/test";

const email = process.env.E2E_ADMIN_EMAIL ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? "";
const suffix = Date.now().toString(36).toUpperCase();
const WF = "/api/v1/workflow";

test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");

/** Calls the API as the person signed in on the page, for setup only. */
async function call<T>(page: Page, company: string | null, method: string, path: string, body?: unknown): Promise<T> {
  return page.evaluate(async ({ company, method, path, body }) => {
    const token = decodeURIComponent(document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))?.split("=")[1] ?? "");
    const r = await fetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { "Content-Type": "application/json", "X-XSRF-TOKEN": token, ...(company ? { "X-Company-Id": company } : {}) } });
    const text = await r.text();
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text}`);
    return text ? JSON.parse(text) : null;
  }, { company, method, path, body });
}

/** The director measures a metric for two weeks, changes its target and approves it; another metric fills itself from a task. */
test("KPI & SLA: weekly values, target, approval and automatic measurement", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`KP${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E KPI ${suffix}`);
  const scoped = page.waitForRequest((r) => r.url().includes("/api/v1/dashboard/summary") && !!r.headers()["x-company-id"]);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  const company = (await scoped).headers()["x-company-id"];

  const me = (await call<{ user: { id: string } }>(page, null, "GET", "/api/v1/auth/session")).user.id;
  const roles = await call<{ id: string; code: string }[]>(page, company, "GET", "/api/v1/roles");
  await call(page, company, "POST", "/api/v1/members", { email: `des-${suffix.toLowerCase()}@example.com`, fullName: "Thiết Kế", initialPassword: `Initial-Passw0rd-${suffix}`,
    roles: [{ roleId: roles.find((r) => r.code === "OPERATIONS_STAFF")!.id }] });
  const members = await call<{ items: { userId: string; fullName: string }[] }>(page, company, "GET", "/api/v1/members?size=50");
  const designer = members.items.find((m) => m.fullName === "Thiết Kế")!.userId;
  await call(page, company, "PUT", `${WF}/team/${me}`, { roleCode: "GD", department: "SYS", canReview: true, canApprove: true });
  await call(page, company, "PUT", `${WF}/team/${designer}`, { roleCode: "DES", department: "IMV", canReview: true, canApprove: true });
  const task = (await call<{ task: { id: string } }>(page, company, "POST", `${WF}/tasks`, { department: "SYS", name: "Rà soát quy trình", sopRef: "SYS-02", taskType: "OTHER", priority: "P2",
    assigneeId: me, reviewerId: designer, startDate: "2026-01-01", deadline: "2099-12-31" })).task.id;
  await call(page, company, "POST", `${WF}/tasks/${task}/start`);

  await page.goto("/workflow/metrics");
  await expect(page.getByText("không dùng để thưởng, phạt")).toBeVisible();
  const images = page.getByTestId("metric-K03-01");
  await expect(images).toContainText("≥ 5 ảnh/ngày");
  await expect(images).toContainText("Chưa đủ số liệu");
  await images.getByRole("button").click();
  const detail = page.getByTestId("metric-detail");
  await detail.getByRole("button", { name: "Bắt đầu đo" }).click();
  await expect(detail.getByText("Đang đo")).toBeVisible();

  for (const [n, value] of ["6.5", "5,5"].entries()) {
    await detail.getByRole("button", { name: "Nhập số tuần" }).click();
    await page.getByRole("combobox", { name: "Tuần (thứ Hai)" }).click();
    await page.getByRole("option").nth(n + 1).click();
    await page.getByRole("combobox", { name: "Thành viên" }).click();
    await page.getByRole("option", { name: /Thiết Kế/ }).click();
    await page.getByLabel("Kết quả", { exact: true }).fill(value);
    await page.getByLabel("Số mẫu").fill("30");
    await page.getByLabel("Nguồn số liệu").fill("F12");
    await page.getByRole("button", { name: "Lưu" }).click();
    await expect(detail.getByTestId("metric-row")).toHaveCount(n + 1);
  }
  await expect(detail.getByTestId("metric-row").first()).toContainText("6,5 ảnh/ngày");

  await detail.getByRole("button", { name: "Sửa mục tiêu" }).click();
  await detail.getByLabel("Mục tiêu mới").fill("7");
  await detail.getByRole("button", { name: "Lưu" }).click();
  await expect(images).toContainText("Chưa đạt");
  await detail.getByRole("button", { name: "Duyệt chính thức" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("≥ 7 ảnh/ngày");
  await page.getByRole("button", { name: "Xác nhận" }).click();
  await expect(detail.getByText("Đã duyệt")).toBeVisible();
  await expect(detail.getByRole("button", { name: "Sửa mục tiêu" })).toHaveCount(0);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(detail).toHaveCount(0);
  await expect(images).toContainText("6 ảnh/ngày");

  await page.getByRole("button", { name: "SLA", exact: true }).click();
  await page.getByTestId("metric-S00-01").getByRole("button").click();
  await expect(detail.getByTestId("metric-row")).toContainText("Tuần chưa xong");
  await expect(detail.getByTestId("metric-row")).toContainText("0 giờ làm việc");
});
