import type { Dictionary } from "./vi";

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** English dictionary. Missing keys fall back to Vietnamese (the default locale). */
export const en: DeepPartial<Dictionary> = {
  app: { name: "Company ERP Pro", tagline: "Enterprise management platform" },
  common: {
    save: "Save", cancel: "Cancel", create: "Create", edit: "Edit", delete: "Delete", close: "Close", confirm: "Confirm",
    search: "Search", searchPlaceholder: "Search…", loading: "Loading…", actions: "Actions", status: "Status", all: "All",
    active: "Active", inactive: "Inactive", suspended: "Suspended", disabled: "Disabled", yes: "Yes", no: "No",
    retry: "Retry", back: "Back", next: "Next", previous: "Previous", export: "Export CSV", saved: "Changes saved",
    deleted: "Deleted", created: "Created", noData: "No data yet", required: "Required", page: "Page {page}/{total}",
    rows: "{count} records", name: "Name", code: "Code", email: "Email", phone: "Phone", address: "Address",
    createdAt: "Created", updatedAt: "Updated", never: "Never", optional: "Optional", comingInPhase: "Phase {phase}",
    errorTitle: "Could not load data", copy: "Copy", copied: "Copied",
  },
  nav: {
    groups: {
      dashboard: "Dashboard", company: "Company", hr: "Human resources", work: "Work & Projects", crm: "CRM & Sales",
      shopify: "Shopify Stores", inventory: "Products & Inventory", procurement: "Suppliers & Purchasing", finance: "Finance",
      approvals: "Approvals", documents: "Documents", reports: "Reports", admin: "System administration",
    },
    dashboard: "Overview", companyProfile: "Company profile", branches: "Branches", members: "Users & members",
    roles: "Roles & permissions", auditLogs: "Audit log", accountSecurity: "Account & security",
    platformCompanies: "Companies", platformUsers: "Platform accounts", notYet: "Not implemented yet — planned for {phase}",
  },
  topbar: {
    searchHint: "Search (Ctrl+K)", theme: "Theme", light: "Light", dark: "Dark", system: "System", language: "Language",
    profile: "Account & security", logout: "Sign out", switchCompany: "Switch company", noCompany: "No company selected",
    superAdmin: "Super Admin",
  },
  search: {
    title: "Global search", placeholder: "Search members, branches, roles, pages…", pages: "Pages", members: "Members",
    branches: "Branches", roles: "Roles", empty: "No results", minChars: "Type at least 2 characters",
  },
  auth: {
    signInTitle: "Sign in", signInSubtitle: "Sign in to continue to the admin console", email: "Email", password: "Password",
    signIn: "Sign in", signingIn: "Signing in…", mfaTitle: "Two-factor authentication",
    mfaSubtitle: "Enter the 6-digit code from your authenticator app", code: "Verification code", verify: "Verify",
    useRecovery: "Use a recovery code", useTotp: "Use authenticator code", recoveryCode: "Recovery code",
    backToLogin: "Back to sign in", signedOut: "Signed out",
  },
  dashboard: {
    title: "Overview", subtitle: "Real figures from implemented modules", activeMembers: "Active members", branches: "Branches",
    roles: "Roles", mfaRate: "2FA adoption", membersByStatus: "Members by status", security: "Account security",
    mfaOn: "2FA enabled", mfaOffLabel: "2FA not enabled", recent: "Recent activity", upcoming: "Other module metrics",
    upcomingText: "Revenue, expenses, profit, projects, overdue tasks and approvals appear when those modules ship (Phase 2–6). The system never shows fake figures.",
    of: "of {total}", noActivity: "No permission to view the audit log, or no activity yet",
  },
  errors: {
    INVALID_CREDENTIALS: "Invalid email or password",
    ACCOUNT_LOCKED: "Account temporarily locked after repeated failed sign-ins. Try again in 15 minutes.",
    ACCOUNT_DISABLED: "This account is disabled",
    RATE_LIMITED: "Too many requests. Please try again later.",
    MFA_INVALID_CODE: "Invalid verification code",
    PERMISSION_DENIED: "You do not have permission for this action",
    COMPANY_ACCESS_DENIED: "You do not have access to this company",
    CONCURRENT_MODIFICATION: "Someone else changed this record. Please reload.",
    VALIDATION_FAILED: "Invalid data",
    NETWORK: "Cannot reach the server",
    INTERNAL_ERROR: "Unexpected error, please retry",
  },
};
