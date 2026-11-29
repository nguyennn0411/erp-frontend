import { describe, expect, it } from "vitest";

import { passwordSchema } from "@/features/account/account-security";
import { loginSchema } from "@/features/auth/login-form";
import { companySchema } from "@/features/company/company-profile";
import { branchSchema } from "@/features/company/branches-view";
import { roleSchema } from "@/features/roles/roles-view";

describe("form schemas mirror backend validation", () => {
  it("login requires a valid email", () => {
    expect(loginSchema.safeParse({ email: "x", password: "p" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.vn", password: "p" }).success).toBe(true);
  });

  it("password policy: 12+ chars with letters and digits, confirmation must match", () => {
    const base = { currentPassword: "old" };
    expect(passwordSchema.safeParse({ ...base, newPassword: "short1", confirmPassword: "short1" }).success).toBe(false);
    expect(passwordSchema.safeParse({ ...base, newPassword: "onlyletterspass", confirmPassword: "onlyletterspass" }).success).toBe(false);
    expect(passwordSchema.safeParse({ ...base, newPassword: "Valid-passw0rd-1", confirmPassword: "Other-passw0rd-1" }).success).toBe(false);
    expect(passwordSchema.safeParse({ ...base, newPassword: "Valid-passw0rd-1", confirmPassword: "Valid-passw0rd-1" }).success).toBe(true);
  });

  it("branch code allows only letters, digits, dash, underscore", () => {
    const ok = { code: "HN-01", name: "Hà Nội", status: "ACTIVE" as const };
    expect(branchSchema.safeParse(ok).success).toBe(true);
    expect(branchSchema.safeParse({ ...ok, code: "HN 01" }).success).toBe(false);
    expect(branchSchema.safeParse({ ...ok, email: "bad" }).success).toBe(false);
  });

  it("company currency must be an ISO-like 3 letter code and month 1-12", () => {
    const ok = { name: "A", baseCurrency: "VND", timezone: "Asia/Ho_Chi_Minh", defaultLocale: "vi" as const, fiscalYearStartMonth: 1, requireMfa: false };
    expect(companySchema.safeParse(ok).success).toBe(true);
    expect(companySchema.safeParse({ ...ok, baseCurrency: "VN" }).success).toBe(false);
    expect(companySchema.safeParse({ ...ok, fiscalYearStartMonth: 13 }).success).toBe(false);
  });

  it("role code format", () => {
    expect(roleSchema.safeParse({ code: "BRANCH_EDITOR", name: "x" }).success).toBe(true);
    expect(roleSchema.safeParse({ code: "bad-code", name: "x" }).success).toBe(false);
  });
});
