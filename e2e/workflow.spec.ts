import { expect, test, type Page } from "@playwright/test";

const email = process.env.E2E_ADMIN_EMAIL ?? "";
const password = process.env.E2E_ADMIN_PASSWORD ?? "";
const suffix = Date.now().toString(36).toUpperCase();

test.skip(!email || !password, "E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD not set");

async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("dialog").last().getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
}

/** Two more members, created through the API (the member screens have their own test). */
async function addMembers(page: Page, companyId: string, names: string[]) {
  await page.evaluate(async ({ companyId, names, suffix }) => {
    const token = decodeURIComponent(document.cookie.split("; ").find((c) => c.startsWith("XSRF-TOKEN="))!.split("=")[1]);
    const headers = { "Content-Type": "application/json", "X-XSRF-TOKEN": token, "X-Company-Id": companyId };
    const roles: { id: string; code: string }[] = await (await fetch("/api/v1/roles", { headers })).json();
    for (const name of names) {
      const r = await fetch("/api/v1/members", { method: "POST", headers, body: JSON.stringify({ email: `${name.toLowerCase()}-${suffix.toLowerCase()}@example.com`,
        fullName: name, initialPassword: `Initial-Passw0rd-${suffix}`, roles: [{ roleId: roles.find((x) => x.code === "OPERATIONS_MANAGER")!.id }] }) });
      if (r.status !== 201) throw new Error(await r.text());
    }
  }, { companyId, names, suffix });
}

/**
 * Operations workflow through the UI: team with rights, a product whose open C2 locks content work, C2 items and questions,
 * and a task going to QC that its performer cannot check. The steps that need a second person's login (QC, approval,
 * acceptance, release of locked work) are covered by the backend OperationsWorkflowIT.
 */
test("workflow: team, C2 locks content work, own work cannot be checked", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`WF${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Workflow ${suffix}`);
  const scoped = page.waitForRequest((r) => r.url().includes("/api/v1/dashboard/summary") && !!r.headers()["x-company-id"]);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await addMembers(page, (await scoped).headers()["x-company-id"], ["Giamdoc", "Quanly"]);

  // team: one approver only → warning; a second one clears it
  await page.goto("/workflow/team");
  const add = async (person: string | RegExp, role: string) => {
    await page.getByTestId("add-wf-member").click();
    await choose(page, "Thành viên", person);
    await choose(page, "Vị trí", role);
    await page.getByTestId("save-wf-member").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  };
  await add("Giamdoc", "Giám đốc");
  await expect(page.getByTestId("single-approver")).toBeVisible();
  await add("Quanly", "Quản lý vận hành");
  await expect(page.getByTestId("single-approver")).toHaveCount(0);
  await add(/^(?!Giamdoc|Quanly|—)/, "Content"); // the signed-in admin does content work
  await expect(page.getByTestId("wf-member-row")).toHaveCount(3);

  // product: C2 open
  await page.goto("/workflow/products");
  await page.getByTestId("new-wf-product").click();
  await page.getByLabel("Mã sản phẩm").fill(`STK-${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill("Tất Giáng Sinh thêu tên");
  await page.getByTestId("save-wf-product").click();
  const item = page.getByTestId("c2-1");
  await item.getByRole("textbox").fill("Theo F01");
  await item.getByRole("button", { name: "Đủ" }).click();
  await expect(page.getByTestId("c2-missing")).not.toContainText("C2-01");
  await expect(page.getByTestId("c2-missing")).toContainText("C2-02");
  await expect(page.getByTestId("c2-1").getByRole("textbox")).toHaveValue("Theo F01");
  await page.getByTestId("c2-3").getByRole("button", { name: "Đủ" }).click();
  await expect(page.getByText("Liên kết sản phẩm ERP có ít nhất một SKU trước")).toBeVisible();
  await expect(page.getByTestId("c2-9").getByRole("button")).toHaveCount(0); // management's item
  await expect(page.getByRole("button", { name: "Gửi duyệt C2" })).toBeDisabled();

  // content work on it is planned but locked
  await page.goto("/workflow/tasks");
  const newTask = async (name: string, dept: string) => {
    await page.getByTestId("new-wf-task").click();
    await page.getByLabel("Tên việc").fill(name);
    if (dept !== "Content") await choose(page, "Phòng", dept);
    else await choose(page, "Sản phẩm", new RegExp(`STK-${suffix}`));
    await page.getByLabel("SOP", { exact: true }).fill("MKT-C02");
    await choose(page, "Người làm", /Content/);
    await choose(page, "Người QC", /Quanly/);
    await page.getByLabel("Hạn chót").fill("2099-12-31");
  };
  await newTask("Viết brief", "Content");
  await expect(page.getByTestId("will-block")).toBeVisible();
  await page.getByTestId("save-wf-task").click();
  await expect(page.getByRole("dialog")).toContainText("Chờ C2 của sản phẩm");
  await expect(page.getByTestId("wf-actions").getByRole("button", { name: "Sửa" })).toBeVisible();
  await expect(page.getByTestId("wf-actions").getByRole("button", { name: "Bắt đầu" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('[data-status="BLOCKED"]').getByTestId("wf-task")).toContainText("Chờ C2");

  // shop-wide work runs: start, send to QC, and then it is out of the performer's hands
  await newTask("Soạn mẫu bàn giao", "Hệ thống");
  await page.getByTestId("save-wf-task").click();
  const actions = page.getByTestId("wf-actions");
  await actions.getByRole("button", { name: "Bắt đầu" }).click();
  await actions.getByRole("button", { name: "Gửi QC" }).click();
  await expect(page.getByTestId("run-action")).toBeDisabled(); // no output link yet
  await page.getByLabel("Link kết quả").fill("https://example.com/mau");
  await page.getByTestId("run-action").click();
  await expect(page.getByTestId("qc-log")).toContainText("Tự kiểm");
  await expect(actions.getByRole("button", { name: "Báo kẹt" })).toBeVisible();
  await expect(actions.getByRole("button", { name: /^(QC|Duyệt)$/ })).toHaveCount(0);

  await page.goto("/workflow/qc");
  await expect(page.getByTestId("queue-toReview")).toContainText("Không có việc chờ");
  await page.getByRole("button", { name: "Tất cả" }).click();
  await expect(page.getByTestId("queue-toReview")).toContainText("Soạn mẫu bàn giao");
});
