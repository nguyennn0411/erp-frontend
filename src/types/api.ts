/** DTOs mirrored from the Spring Boot API (see docs/API.md). */

export type Page<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  superAdmin: boolean;
  mfaEnabled: boolean;
  mustChangePassword: boolean;
};

export type SessionResponse = { authenticated: boolean; user: SessionUser | null };

export type LoginResponse = { status: "AUTHENTICATED" | "MFA_REQUIRED"; user: SessionUser | null };

export type Account = {
  id: string;
  email: string;
  fullName: string;
  locale: "vi" | "en";
  superAdmin: boolean;
  mfaEnabled: boolean;
  recoveryCodesRemaining: number;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  passwordChangedAt: string | null;
};

export type MyCompany = {
  id: string;
  code: string;
  name: string;
  member: boolean;
  roles: string[];
  requireMfa: boolean;
};

export type ScopeType = "COMPANY" | "BRANCH" | "DEPARTMENT" | "STORE" | "WAREHOUSE" | "PROJECT";

export type MyAccess = {
  companyId: string;
  companyName: string;
  superAdmin: boolean;
  roles: string[];
  permissions: string[];
  scopedGrants: { permission: string; scopeType: ScopeType; scopeId: string }[];
};

export type Company = {
  id: string;
  code: string;
  name: string;
  legalName: string | null;
  taxCode: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  baseCurrency: string;
  timezone: string;
  defaultLocale: "vi" | "en";
  fiscalYearStartMonth: number;
  requireMfa: boolean;
  status: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type Branch = {
  id: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  status: "ACTIVE" | "INACTIVE";
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type Assignment = {
  id: string;
  roleId: string;
  roleCode: string | null;
  roleName: string | null;
  scopeType: ScopeType;
  scopeId: string | null;
};

export type Member = {
  id: string;
  userId: string;
  email: string;
  fullName: string;
  status: "ACTIVE" | "SUSPENDED";
  jobTitle: string | null;
  joinedAt: string;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  version: number;
  roles: Assignment[];
};

export type Permission = { code: string; module: string; resource: string; action: string; description: string | null };

export type Role = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  systemRole: boolean;
  editable: boolean;
  permissions: string[];
  memberCount: number;
  version: number;
  updatedAt: string;
};

export type AuditEntry = {
  id: string;
  action: string;
  resourceType: string | null;
  resourceId: string | null;
  summary: string | null;
  actorUserId: string | null;
  actorEmail: string | null;
  ipAddress?: string | null;
  details?: string | null;
  createdAt: string;
};

export type DashboardSummary = {
  companyId: string;
  companyName: string;
  baseCurrency: string;
  members: { totalMembers: number; activeMembers: number; suspendedMembers: number; mfaEnabledMembers: number; roles: number };
  branches: { total: number; active: number };
  mfaAdoptionRate: number;
  hr: {
    employees: { employed: number; probation: number; onLeave: number; terminated: number };
    pendingLeaveRequests: number | null;
    checkedInToday: number | null;
  } | null;
  work: { myOpenTasks: number; myOverdueTasks: number; activeProjects: number };
  payrollAwaitingApproval: number | null;
  sales30d: import("./commerce").StoreSales[] | null;
  recentActivity: AuditEntry[];
  generatedAt: string;
};

export type AdminUser = {
  id: string;
  email: string;
  fullName: string;
  status: "ACTIVE" | "DISABLED";
  superAdmin: boolean;
  mfaEnabled: boolean;
  locked: boolean;
  lastLoginAt: string | null;
  createdAt: string;
};

export * from "./hr";
export * from "./commerce";
export * from "./inventory";
export * from "./workflow";
export * from "./notifications";

export type WfImportResult = "CREATE" | "SKIP" | "ERROR";
/** Outcome per row of an F01 / F26 workbook; the fingerprint confirms exactly this outcome. */
export type WfImport = {
  form: "F01" | "F26"; fingerprint: string; created: number; skipped: number; failed: number;
  rows: { sheet: string; row: number; type: "PRODUCT" | "QUESTION" | "TASK"; ref: string | null; title: string | null; result: WfImportResult; status: string | null; messages: { code: string; detail: string | null }[] }[];
  people: { name: string; rows: number; userId: string | null }[];
  notImported: { sheet: string; rows: number }[];
};
