import { type Browser, expect, type Page, test } from "@playwright/test";

const email = process.env.E2E_ADMIN_EMAIL ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? "";
const suffix = Date.now().toString(36).toUpperCase();
const WF = "/api/v1/workflow";

test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");

/** Calls the API as the person signed in on the page. Used for setup; what is under test goes through the screens. */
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

async function signIn(page: Page, user: string, secret: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(user);
  await page.getByLabel("Mật khẩu").fill(secret);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).not.toHaveURL(/\/login/);
}

/** A colleague with an own login: created by the admin, first sign-in changes the password. */
async function colleague(browser: Browser, admin: Page, company: string, roleId: string, name: string) {
  const user = `${name.toLowerCase()}-${suffix.toLowerCase()}@example.com`;
  const initial = `Initial-Passw0rd-${suffix}`;
  const own = `Changed-Passw0rd-${suffix}`;
  await call(admin, company, "POST", "/api/v1/members", { email: user, fullName: name, initialPassword: initial, roles: [{ roleId }] });
  const page = await (await browser.newContext()).newPage();
  await signIn(page, user, initial);
  await page.getByLabel("Mật khẩu hiện tại").first().fill(initial);
  await page.locator("#newPassword").fill(own);
  await page.locator("#confirmPassword").fill(own);
  await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
  await expect(page.getByTestId("must-change-password")).toHaveCount(0);
  if (/\/login/.test(page.url())) await signIn(page, user, own);
  return page;
}

/**
 * Four people with their own logins: R&D hands an approved output to Website, Website returns it with an error, R&D repairs it,
 * QC rechecks, the repaired version is received and the task closes. Then the Go-Live list and the coordination page.
 */
test("coordination: hand-off, return, repair, receipt and Go-Live between departments", async ({ page, browser }) => {
  test.setTimeout(300_000);
  await signIn(page, email, password);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`CO${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Coordination ${suffix}`);
  const scoped = page.waitForRequest((r) => r.url().includes("/api/v1/dashboard/summary") && !!r.headers()["x-company-id"]);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  const company = (await scoped).headers()["x-company-id"];
  await expect(page).toHaveURL(/\/dashboard$/);

  const roles = await call<{ id: string; code: string }[]>(page, company, "GET", "/api/v1/roles");
  const role = (c: string) => roles.find((r) => r.code === c)!.id;
  const director = await colleague(browser, page, company, role("OPERATIONS_MANAGER"), "Giamdoc");
  const manager = await colleague(browser, page, company, role("OPERATIONS_MANAGER"), "Quanly");
  const web = await colleague(browser, page, company, role("OPERATIONS_STAFF"), "Nhanweb");
  const id = async (p: Page) => (await call<{ user: { id: string } }>(p, null, "GET", "/api/v1/auth/session")).user.id;
  const [me, gd, ql, wb] = [await id(page), await id(director), await id(manager), await id(web)];
  const join = (user: string, roleCode: string, department: string, right: boolean) =>
    call(page, company, "PUT", `${WF}/team/${user}`, { roleCode, department, canReview: right, canApprove: right });
  await join(me, "RND", "RND", false);
  await join(gd, "GD", "SYS", true);
  await join(ql, "QL", "SYS", true);
  await join(wb, "WEB", "WEB", false);

  // an approved R&D output on a product whose C2 is complete
  const erp = await call<{ id: string }>(page, company, "POST", "/api/v1/products", { name: "Tất thêu tên", variants: [{ sku: `STK-${suffix}-L` }] });
  const product = (await call<{ product: { id: string } }>(manager, company, "POST", `${WF}/products`, { code: `STK-${suffix}`, name: "Tất Giáng Sinh thêu tên", erpProductId: erp.id })).product.id;
  for (let n = 1; n <= 13; n++) await call(manager, company, "PUT", `${WF}/products/${product}/c2/${n}`, { status: "OK", note: "F01" });
  await call(page, company, "POST", `${WF}/products/${product}/c2/submit`);
  await call(manager, company, "POST", `${WF}/products/${product}/c2/approve`);
  const task = (await call<{ task: { id: string } }>(manager, company, "POST", `${WF}/tasks`, { department: "RND", productId: product, name: "Chốt bảng giá và SKU", sopRef: "RND-01",
    taskType: "OTHER", priority: "P2", assigneeId: me, reviewerId: ql, startDate: "2026-01-01", deadline: "2099-12-31" })).task.id;
  const step = (p: Page, action: string, body?: unknown) => call(p, company, "POST", `${WF}/tasks/${task}/${action}`, body);
  await step(page, "start");
  await step(page, "submit", { outputLink: "https://example.com/approved", outputVersion: "V01" });
  await step(manager, "qc", {});
  await step(director, "decision", { decision: "APPROVED" });

  // R&D hands it over from the coordination page
  await page.goto("/workflow/overview");
  await expect(page.getByTestId("wf-wait")).toContainText("Đã duyệt, chưa bàn giao");
  await page.getByRole("button", { name: "Chốt bảng giá và SKU" }).click();
  await page.getByTestId("wf-actions").getByRole("button", { name: "Bàn giao" }).click();
  const send = page.getByRole("dialog").last();
  await send.getByRole("combobox", { name: "Loại bàn giao" }).click();
  await page.getByRole("option", { name: /^H03/ }).click();
  await send.getByLabel("Số lượng").fill("1 bảng giá = 12 SKU");
  await send.getByLabel("Điểm chưa xác minh / giới hạn").fill("Không có");
  await expect(page.getByTestId("send-handoff")).toBeDisabled(); // parts not ticked
  for (const box of await page.getByTestId("handoff-parts").getByRole("checkbox").all()) await box.click();
  await web.goto("/workflow/handoffs");
  await expect(web.getByText("Không có bàn giao nào")).toBeVisible();
  await expect(web.getByTestId("unread-count")).toHaveCount(0);
  await page.getByTestId("send-handoff").click();
  await expect(page.getByTestId("wf-handoff")).toContainText("Chờ nhận");

  // Website is told without reloading: count, message, and the open page shows the hand-off
  await expect(web.getByText("Bạn có 1 thông báo mới")).toBeVisible({ timeout: 40_000 });
  await expect(web.getByTestId("wf-handoff")).toBeVisible();
  await expect(web.getByTestId("unread-count")).toHaveText("1");
  await web.getByTestId("notification-bell").click();
  await expect(web.getByTestId("notice")).toContainText("Có bàn giao chờ bạn nhận");
  await web.getByTestId("notice").click();
  await expect(web.getByRole("dialog").getByRole("button", { name: "Kiểm tra nhận" })).toBeVisible();
  await expect(web.getByTestId("unread-count")).toHaveCount(0);
  await web.keyboard.press("Escape");
  await expect(web.getByRole("dialog")).toHaveCount(0);

  // Website returns it
  await web.getByRole("button", { name: "Kiểm tra nhận" }).click();
  await expect(web.getByTestId("accept-handoff")).toBeDisabled();
  await expect(web.getByRole("button", { name: "Trả lại" })).toBeDisabled();
  await web.getByRole("button", { name: "Thêm lỗi" }).click();
  await web.getByLabel("Ở đâu – sai gì – đúng phải là gì").fill("Thiếu giá size XL");
  await web.getByRole("button", { name: "Trả lại" }).click();
  await expect(web.getByText("Không có bàn giao nào")).toBeVisible();

  // R&D repairs, QC rechecks
  await page.goto("/workflow/issues");
  await expect(page.getByTestId("wf-issue")).toContainText("Thiếu giá size XL");
  await page.getByRole("button", { name: "Báo đã sửa" }).click();
  await page.getByLabel("Nguyên nhân gốc").fill("Bỏ sót size mới");
  await page.getByLabel("Đã sửa thế nào").fill("Thêm giá XL");
  await page.getByTestId("run-issue").click();
  await expect(page.getByTestId("wf-issue")).toContainText("Chờ kiểm lại");
  await step(page, "submit", { outputLink: "https://example.com/approved", outputVersion: "V02" });
  await manager.goto("/workflow/issues");
  await manager.getByRole("button", { name: "Kiểm tra lại", exact: true }).click();
  await manager.getByRole("button", { name: "Đã đúng" }).click();
  await expect(manager.getByText("Không có lỗi nào")).toBeVisible();
  await step(manager, "qc", {});
  await step(director, "decision", { decision: "APPROVED" });

  // handed over again and received: the only receiving department confirmed, so the task is done
  await page.goto("/workflow/handoffs");
  await page.getByRole("button", { name: "Tôi đã gửi" }).click();
  await page.getByRole("button", { name: "Gửi lại" }).click();
  for (const box of await page.getByTestId("handoff-parts").getByRole("checkbox").all()) await box.click();
  await page.getByTestId("send-handoff").click();
  await expect(page.getByText("lần 2")).toBeVisible();
  await web.goto("/workflow/handoffs");
  await web.getByRole("button", { name: "Kiểm tra nhận" }).click();
  for (const box of await web.getByTestId("receipt-checks").getByRole("checkbox").all()) await box.click();
  await web.getByTestId("accept-handoff").click();
  await expect(web.getByText("Không có bàn giao nào")).toBeVisible();
  const detail = await call<{ task: { status: string } }>(page, company, "GET", `${WF}/tasks/${task}`);
  expect(detail.task.status).toBe("DONE");

  // Go-Live: Website can set its own items only
  await web.goto("/workflow/products");
  await web.getByRole("button", { name: `STK-${suffix}`, exact: true }).click();
  await expect(web.getByTestId("c3-M1").getByRole("button")).toHaveCount(0);
  await web.getByTestId("c3-W1").getByRole("button", { name: "Cập nhật" }).click();
  await expect(web.getByTestId("save-c3")).toBeDisabled(); // no evidence yet
  await web.getByLabel("Bằng chứng (link / mã dòng)").fill("F16-ROW-01");
  await web.getByTestId("save-c3").click();
  await expect(web.getByTestId("c3-W1")).toContainText("Đạt");
  await expect(web.getByTestId("c3")).toContainText("1/19");
  for (const c of ["M1", "M2", "M3", "I1", "I2", "I3", "I4", "W2", "W3", "W4"]) {
    await call(manager, company, "PUT", `${WF}/products/${product}/c3/${c}`, { status: "PASS", evidenceForm: "F27", evidence: "C3-01" });
  }
  await web.reload();
  await web.getByRole("button", { name: `STK-${suffix}`, exact: true }).click();
  await web.getByRole("button", { name: "Gửi duyệt C3" }).click();
  await expect(web.getByTestId("c3")).toContainText("Gửi duyệt: Nhanweb");
  await director.goto("/workflow/products");
  await director.getByRole("button", { name: `STK-${suffix}`, exact: true }).click();
  await director.getByRole("button", { name: "Duyệt đăng web" }).click();
  await expect(director.getByTestId("c3")).toContainText("Duyệt web: Giamdoc");
  await director.getByRole("button", { name: "Quyết định ra mắt" }).click();
  await director.getByLabel("Lý do").fill("Bán trước, chờ tracking");
  await director.getByRole("button", { name: "Xác nhận" }).click();
  await expect(director.getByTestId("c3")).toContainText("Bán, chưa chạy Ads");

  await page.goto("/workflow/overview");
  await expect(page.getByTestId("wf-totals")).toContainText("1 việc xong");
  await expect(page.getByText("Không có việc nào bị kẹt giữa các phòng")).toBeVisible();

  // the price changes after the hand-off: Website is told and gets work only once the director approved
  await page.goto("/workflow/changes");
  await page.getByRole("button", { name: "Báo thay đổi" }).click();
  await page.getByRole("combobox", { name: "Sản phẩm" }).click();
  await page.getByRole("option", { name: new RegExp(suffix) }).click();
  await page.getByLabel("Thay đổi gì").fill("Giá bán size L");
  await page.getByLabel("Giá trị cũ").fill("30.31 USD");
  await page.getByLabel("Giá trị mới").fill("27.99 USD");
  await page.getByLabel("Áp dụng từ").fill("2099-01-01");
  await page.getByLabel("Phiên bản mới").fill("V03");
  const party = page.getByTestId("party-WEB");
  await expect(party).toContainText("Chốt bảng giá và SKU");
  await expect(party.getByRole("combobox", { name: "Người làm" })).toContainText("Nhanweb"); // who received it
  await party.getByLabel("Hạn chót").fill("2099-01-01");
  await expect(page.getByTestId("send-change")).toBeDisabled();
  await party.getByLabel("Cần cập nhật gì").fill("Sửa giá trên trang sản phẩm");
  await page.getByTestId("send-change").click();
  await expect(page.getByTestId("wf-change")).toContainText("Chờ duyệt");
  await expect(page.getByRole("button", { name: "Duyệt và báo các phòng" })).toHaveCount(0); // not the own change
  await director.goto("/workflow/changes");
  await director.getByRole("button", { name: "Duyệt và báo các phòng" }).click();
  await expect(director.getByTestId("wf-change")).toContainText("Còn 1 phòng chưa xong");
  await web.goto("/dashboard");
  await web.getByTestId("notification-bell").click();
  await web.getByTestId("notice").filter({ hasText: "Dữ liệu đã đổi, bạn cần cập nhật" }).click();
  await expect(web.getByRole("dialog")).toContainText("30.31 USD → 27.99 USD");
  await expect(web.getByRole("dialog").getByRole("button", { name: "Bắt đầu" })).toBeVisible();
});
