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

/** Picks an option of a Radix select identified by its accessible label (scoped to the dialog when given). */
async function choose(page: Page, label: string, option: string | RegExp) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option }).first().click();
}

test("HRM & projects flow on a fresh company: department, employee, leave approval, payroll, task", async ({ page }) => {
  test.setTimeout(180_000);
  await login(page);

  // fresh company (super admin becomes owner)
  await page.goto("/platform/companies");
  await page.getByTestId("create-company").click();
  await page.getByLabel("Mã", { exact: true }).fill(`P2${suffix}`);
  await page.getByLabel("Tên", { exact: true }).fill(`E2E Phase 2 ${suffix}`);
  await page.getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("dashboard-work")).toBeVisible();

  // flow 2: department + org chart
  await page.goto("/org/departments");
  await page.getByRole("button", { name: "Thêm phòng ban" }).click();
  await page.getByLabel("Mã", { exact: true }).fill("KD");
  await page.getByLabel("Tên", { exact: true }).fill(`Kinh doanh ${suffix}`);
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("department-row")).toContainText(`Kinh doanh ${suffix}`);
  await page.goto("/org/chart");
  await expect(page.getByTestId("org-node")).toContainText(`Kinh doanh ${suffix}`);

  // flow 3: employee in the department
  await page.goto("/hr/employees");
  await page.getByRole("button", { name: "Thêm nhân viên" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mã NV").fill("NV001");
  await dialog.getByLabel("Họ và tên").fill(`Trần Thị E2E ${suffix}`);
  await choose(page, "Phòng ban", new RegExp(`Kinh doanh ${suffix}`));
  await choose(page, "Trạng thái", "Đang làm việc");
  await dialog.getByLabel("Ngày vào làm").fill("2026-01-05");
  await dialog.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("employee-row")).toContainText(`Trần Thị E2E ${suffix}`);

  // private data section is visible to the owner and editable
  await page.getByRole("link", { name: `Trần Thị E2E ${suffix}` }).click();
  await page.getByRole("button", { name: "Sửa thông tin cá nhân" }).click();
  await page.getByLabel("CCCD/CMND").fill("079200012345");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("private-info")).toContainText("079200012345");

  // flow 6: leave request on behalf of the employee, approved from the approvals queue
  await page.goto("/hr/leave");
  await page.getByRole("button", { name: "Cho nhân viên" }).click();
  await choose(page, "Nhân viên", /NV001/);
  await choose(page, "Loại nghỉ", /Nghỉ phép năm/);
  await page.getByLabel("Từ ngày").fill("2027-03-01");
  await page.getByLabel("Đến ngày").fill("2027-03-02");
  await page.getByLabel("Lý do").fill("E2E");
  await page.getByRole("dialog").getByRole("button", { name: "Tạo mới" }).click();
  const pending = page.getByTestId("leave-row").filter({ hasText: "NV001" }).first();
  await expect(pending).toContainText("Chờ duyệt");
  await pending.getByRole("button", { name: "Duyệt" }).click();
  await page.getByRole("tab", { name: "Tất cả đơn" }).click();
  await expect(page.getByTestId("leave-row").filter({ hasText: "NV001" }).first()).toContainText("Đã duyệt");

  // flow 7 (preparation): salary + payroll run calculated from leave; the submitter cannot approve (SoD)
  await page.goto("/hr/payroll");
  await page.getByRole("tab", { name: "Lương nhân viên" }).click();
  await page.getByTestId("compensation-row").filter({ hasText: "NV001" }).getByRole("button", { name: "Thiết lập lương" }).click();
  await page.getByLabel("Lương cơ bản").fill("20000000");
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByTestId("compensation-row").filter({ hasText: "NV001" })).toContainText("20.000.000");
  await page.getByRole("tab", { name: "Kỳ lương" }).click();
  await page.getByRole("button", { name: "Tạo kỳ lương" }).click();
  await page.getByLabel("Tên kỳ lương").fill(`Lương 03/2027 ${suffix}`);
  await page.getByLabel("Từ ngày").fill("2027-03-01");
  await page.getByLabel("Đến ngày").fill("2027-03-31");
  await page.getByRole("dialog").getByRole("button", { name: "Tạo mới" }).click();
  await expect(page).toHaveURL(/\/hr\/payroll\/.+/);
  await expect(page.getByTestId("payroll-line")).toHaveCount(1);
  await page.getByRole("button", { name: "Gửi duyệt" }).click();
  await expect(page.getByText("Người gửi duyệt không thể tự duyệt kỳ lương")).toBeVisible();
  await expect(page.getByRole("button", { name: "Duyệt", exact: true })).toHaveCount(0);

  // flow 5: project, task, Kanban move, comment
  await page.goto("/work/projects");
  await page.getByRole("button", { name: "Tạo dự án" }).click();
  await page.getByLabel("Mã dự án").fill("WEB");
  await page.getByRole("dialog").getByLabel("Tên", { exact: true }).fill(`Website ${suffix}`);
  await page.getByRole("dialog").getByRole("button", { name: "Lưu" }).click();
  await expect(page).toHaveURL(/\/work\/projects\/.+/);
  const todo = page.getByTestId("column-TODO");
  await todo.getByLabel("Thêm công việc").first().fill("Thiết kế trang chủ");
  await todo.getByRole("button", { name: "Thêm công việc" }).click();
  const card = todo.getByTestId("task-card").filter({ hasText: "Thiết kế trang chủ" });
  await expect(card).toContainText("WEB-1");
  await card.getByRole("combobox", { name: "Chuyển sang" }).click();
  await page.getByRole("option", { name: "Đang làm" }).click();
  await expect(page.getByTestId("column-IN_PROGRESS").getByTestId("task-card")).toContainText("WEB-1");

  await page.getByTestId("column-IN_PROGRESS").getByText("Thiết kế trang chủ").click();
  await page.getByRole("tab", { name: "Bình luận" }).click();
  await page.getByLabel("Viết bình luận…").fill("Đã bắt đầu");
  await page.getByRole("button", { name: "Gửi" }).click();
  await expect(page.getByTestId("task-comment")).toContainText("Đã bắt đầu");
  await page.getByRole("tab", { name: "Lịch sử" }).click();
  await expect(page.getByTestId("task-activity")).toContainText("đã chuyển trạng thái");
});
