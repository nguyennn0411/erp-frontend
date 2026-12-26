import {
  Activity,
  ArrowLeftRight,
  ClipboardCheck,
  ClipboardList,
  Factory,
  History,
  ShoppingCart,
  SquareKanban,
  UsersRound,
  TriangleAlert,
  Waypoints,
  Workflow,
  Warehouse,
  BarChart3,
  Boxes,
  Briefcase,
  Building,
  Building2,
  CalendarDays,
  Clock,
  Contact,
  Package,
  PackageCheck,
  Receipt,
  RefreshCw,
  Store,
  FolderKanban,
  IdCard,
  ListTodo,
  Target,
  Network,
  CheckSquare,
  FileText,
  FilePenLine,
  FileSpreadsheet,
  Gauge,
  Handshake,
  KeyRound,
  LayoutDashboard,
  type LucideIcon,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";

import type { TranslationKey } from "@/lib/i18n";

export type NavItem = {
  href: string;
  label: TranslationKey;
  icon: LucideIcon;
  /** Shown only when the user holds this permission (UI hint; the API enforces it). */
  permission?: string;
  /** Shown when the user holds any of these permissions (instead of `permission`). */
  anyPermission?: string[];
  anyScope?: boolean;
  superAdminOnly?: boolean;
};

export type NavGroup = {
  id: string;
  label: TranslationKey;
  icon: LucideIcon;
  items: NavItem[];
  /** Module not implemented yet: rendered disabled with the planned phase, never as a fake page. */
  plannedPhase?: number;
};

export const navGroups: NavGroup[] = [
  {
    id: "dashboard",
    label: "nav.groups.dashboard",
    icon: LayoutDashboard,
    items: [{ href: "/dashboard", label: "nav.dashboard", icon: LayoutDashboard, permission: "dashboard:read" }],
  },
  {
    id: "company",
    label: "nav.groups.company",
    icon: Building2,
    items: [
      { href: "/company/profile", label: "nav.companyProfile", icon: Building2, permission: "company:read" },
      { href: "/company/branches", label: "nav.branches", icon: Building, permission: "branch:read", anyScope: true },
      { href: "/org/departments", label: "nav.departments", icon: Network, permission: "department:read", anyScope: true },
      { href: "/org/chart", label: "nav.orgChart", icon: Network, permission: "department:read", anyScope: true },
      { href: "/org/positions", label: "nav.positions", icon: Briefcase, permission: "position:read", anyScope: true },
    ],
  },
  {
    id: "hr",
    label: "nav.groups.hr",
    icon: Users,
    items: [
      { href: "/hr/portal", label: "nav.portal", icon: IdCard },
      { href: "/hr/employees", label: "nav.employees", icon: Users, permission: "employee:read", anyScope: true },
      { href: "/hr/attendance", label: "nav.attendance", icon: Clock, permission: "attendance:read", anyScope: true },
      { href: "/hr/leave", label: "nav.leave", icon: CalendarDays, permission: "leave:read", anyScope: true },
      { href: "/hr/payroll", label: "nav.payroll", icon: Wallet, permission: "payroll:read" },
      { href: "/hr/kpi", label: "nav.kpi", icon: Target, permission: "kpi:read", anyScope: true },
    ],
  },
  {
    id: "workflow",
    label: "nav.groups.workflow",
    icon: Workflow,
    items: [
      { href: "/workflow/overview", label: "nav.wfOverview", icon: Waypoints, permission: "workflow:read" },
      { href: "/workflow/products", label: "nav.wfProducts", icon: Package, permission: "workflow:read" },
      { href: "/workflow/tasks", label: "nav.wfTasks", icon: SquareKanban, permission: "workflow:read" },
      { href: "/workflow/qc", label: "nav.wfQc", icon: ClipboardCheck, permission: "workflow:read" },
      { href: "/workflow/handoffs", label: "nav.wfHandoffs", icon: Handshake, permission: "workflow:read" },
      { href: "/workflow/changes", label: "nav.wfChanges", icon: FilePenLine, permission: "workflow:read" },
      { href: "/workflow/issues", label: "nav.wfIssues", icon: TriangleAlert, permission: "workflow:read" },
      { href: "/workflow/metrics", label: "nav.wfMetrics", icon: Gauge, permission: "workflow:read" },
      { href: "/workflow/team", label: "nav.wfTeam", icon: UsersRound, permission: "workflow:read" },
      { href: "/workflow/import", label: "nav.wfImport", icon: FileSpreadsheet, permission: "workflow:manage" },
    ],
  },
  {
    id: "work",
    label: "nav.groups.work",
    icon: CheckSquare,
    items: [
      { href: "/work/my-tasks", label: "nav.myTasks", icon: ListTodo },
      { href: "/work/projects", label: "nav.projects", icon: FolderKanban },
    ],
  },
  {
    id: "crm",
    label: "nav.groups.crm",
    icon: Handshake,
    items: [
      { href: "/crm/customers", label: "nav.customers", icon: Contact, permission: "customer:read" },
      { href: "/sales/orders", label: "nav.orders", icon: Receipt, permission: "order:read", anyScope: true },
      { href: "/fulfillment", label: "nav.fulfillmentBoard", icon: PackageCheck, permission: "fulfillment:read" },
    ],
  },
  {
    id: "shopify",
    label: "nav.groups.shopify",
    icon: ShoppingBag,
    items: [
      { href: "/shopify/stores", label: "nav.stores", icon: Store, permission: "store:read", anyScope: true },
      { href: "/shopify/sync", label: "nav.syncDashboard", icon: RefreshCw, permission: "store:read", anyScope: true },
    ],
  },
  {
    id: "inventory",
    label: "nav.groups.inventory",
    icon: Boxes,
    items: [
      { href: "/inventory/products", label: "nav.products", icon: Package, permission: "product:read" },
      { href: "/inventory/warehouses", label: "nav.warehouses", icon: Warehouse, permission: "warehouse:read", anyScope: true },
      { href: "/inventory/stock", label: "nav.stock", icon: Boxes, permission: "inventory:read", anyScope: true },
      { href: "/inventory/documents", label: "nav.stockDocuments", icon: ArrowLeftRight, permission: "inventory:read", anyScope: true },
      { href: "/inventory/movements", label: "nav.movements", icon: History, permission: "inventory:read", anyScope: true },
    ],
  },
  {
    id: "procurement",
    label: "nav.groups.procurement",
    icon: Truck,
    items: [
      { href: "/procurement", label: "nav.procurementDashboard", icon: LayoutDashboard, anyPermission: ["purchase_order:read", "purchase_request:read"] },
      { href: "/procurement/suppliers", label: "nav.suppliers", icon: Factory, permission: "supplier:read" },
      { href: "/procurement/requests", label: "nav.purchaseRequests", icon: ClipboardList, anyPermission: ["purchase_request:read", "purchase_request:create"] },
      { href: "/procurement/orders", label: "nav.purchaseOrders", icon: ShoppingCart, permission: "purchase_order:read" },
    ],
  },
  { id: "finance", label: "nav.groups.finance", icon: Wallet, items: [], plannedPhase: 5 },
  { id: "approvals", label: "nav.groups.approvals", icon: Briefcase, items: [], plannedPhase: 5 },
  { id: "documents", label: "nav.groups.documents", icon: FileText, items: [], plannedPhase: 6 },
  { id: "reports", label: "nav.groups.reports", icon: BarChart3, items: [], plannedPhase: 6 },
  {
    id: "admin",
    label: "nav.groups.admin",
    icon: ShieldCheck,
    items: [
      { href: "/admin/members", label: "nav.members", icon: Users, permission: "member:read" },
      { href: "/admin/roles", label: "nav.roles", icon: KeyRound, permission: "role:read" },
      { href: "/admin/audit-logs", label: "nav.auditLogs", icon: Activity, permission: "audit:read" },
      { href: "/platform/companies", label: "nav.platformCompanies", icon: Building2, superAdminOnly: true },
      { href: "/platform/users", label: "nav.platformUsers", icon: UserCog, superAdminOnly: true },
    ],
  },
];

/** The most specific nav item for a path ("/procurement/orders" wins over "/procurement"). */
export function findNavItem(pathname: string): { group: NavGroup; item: NavItem } | null {
  let best: { group: NavGroup; item: NavItem } | null = null;
  for (const group of navGroups) {
    for (const item of group.items) {
      if ((pathname === item.href || pathname.startsWith(item.href + "/")) && (!best || item.href.length > best.item.href.length)) {
        best = { group, item };
      }
    }
  }
  return best;
}
