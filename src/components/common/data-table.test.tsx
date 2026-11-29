import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/render";

import { columnHelper, DataTable, Pagination } from "./data-table";

type Row = { id: string; name: string };
const helper = columnHelper<Row>();
const columns = helper.columns([helper.accessor("name", { header: "Tên" })]);

describe("DataTable", () => {
  it("renders rows and toggles server-side sort", async () => {
    const onSort = vi.fn();
    renderWithProviders(
      <DataTable columns={columns} data={[{ id: "1", name: "Hà Nội" }, { id: "2", name: "Đà Nẵng" }]} getRowId={(r) => r.id}
        emptyText="none" sortable={["name"]} sort={null} onSortChange={onSort} />,
    );
    expect(screen.getByText("Hà Nội")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Tên/ }));
    expect(onSort).toHaveBeenCalledWith({ field: "name", dir: "asc" });
  });

  it("shows empty and error states", () => {
    const { unmount } = renderWithProviders(<DataTable columns={columns} data={[]} getRowId={(r) => r.id} emptyText="Chưa có dữ liệu" />);
    expect(screen.getByTestId("empty-state")).toHaveTextContent("Chưa có dữ liệu");
    unmount();
    renderWithProviders(<DataTable columns={columns} data={[]} getRowId={(r) => r.id} emptyText="x" error={new TypeError("fetch failed")} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Không kết nối được máy chủ");
  });

  it("supports select-all for bulk actions", async () => {
    const onSelected = vi.fn();
    renderWithProviders(
      <DataTable columns={columns} data={[{ id: "1", name: "A" }, { id: "2", name: "B" }]} getRowId={(r) => r.id} emptyText="x"
        selectable selected={new Set()} onSelectedChange={onSelected} />,
    );
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all" }));
    expect(onSelected).toHaveBeenCalledWith(new Set(["1", "2"]));
  });

  it("pagination disables out-of-range navigation", async () => {
    const onPage = vi.fn();
    renderWithProviders(<Pagination page={0} totalPages={3} totalElements={45} onPageChange={onPage} />);
    expect(screen.getByText("Trang 1/3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trước" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Tiếp" }));
    expect(onPage).toHaveBeenCalledWith(1);
  });
});
