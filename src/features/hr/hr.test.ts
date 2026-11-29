import { describe, expect, it } from "vitest";

import { employeeWorkSchema } from "../employees/employee-form";
import { buildTree, departmentSchema } from "../org/departments-view";
import { currentQuarter, isoDate, minutesToHours, monthRange } from "./shared";

describe("Phase 2 helpers and schemas", () => {
  it("builds a department tree and keeps orphans as roots", () => {
    const tree = buildTree([
      { id: "a", parentId: null }, { id: "b", parentId: "a" }, { id: "c", parentId: "b" }, { id: "x", parentId: "missing" },
    ]);
    expect(tree.map((n) => n.id)).toEqual(["a", "x"]);
    expect(tree[0]!.children[0]!.children[0]!.id).toBe("c");
  });

  it("validates departments like the API", () => {
    const base = { code: "SALES", name: "Kinh doanh", parentId: null, branchId: null, managerUserId: null, status: "ACTIVE" as const };
    expect(departmentSchema.safeParse(base).success).toBe(true);
    expect(departmentSchema.safeParse({ ...base, code: "có dấu" }).success).toBe(false);
  });

  it("requires a termination date for terminated employees", () => {
    const work = {
      code: "E1", fullName: "Nguyễn Văn A", workEmail: "", workPhone: "", userId: null, departmentId: null, positionId: null,
      managerId: null, employmentType: "FULL_TIME" as const, status: "TERMINATED" as const, hireDate: "2026-01-01", terminationDate: "",
    };
    expect(employeeWorkSchema.safeParse(work).success).toBe(false);
    expect(employeeWorkSchema.safeParse({ ...work, terminationDate: "2026-06-30" }).success).toBe(true);
  });

  it("formats durations and periods", () => {
    expect(minutesToHours(485)).toBe("8h05");
    expect(minutesToHours(null)).toBe("—");
    expect(currentQuarter(new Date(2027, 10, 3))).toBe("2027-Q4");
    expect(isoDate(new Date(2027, 1, 9))).toBe("2027-02-09");
    expect(monthRange(new Date(2027, 1, 15))).toEqual({ from: "2027-02-01", to: "2027-02-28" });
  });
});
