/** Phase 2 DTOs (organization, HR, payroll, KPI, projects, tasks) mirrored from the API. */

export type Department = {
  id: string; code: string; name: string; description: string | null; parentId: string | null; parentName: string | null;
  branchId: string | null; managerUserId: string | null; managerName: string | null; status: "ACTIVE" | "INACTIVE";
  version: number; createdAt: string; updatedAt: string;
};

export type Position = {
  id: string; code: string; name: string; departmentId: string | null; level: number | null; description: string | null;
  status: "ACTIVE" | "INACTIVE"; version: number;
};

export type OrgNode = {
  id: string; parentId: string | null; code: string; name: string; status: string; managerUserId: string | null;
  managerName: string | null; headcount: number;
};
export type OrgChart = { departments: OrgNode[]; unassignedHeadcount: number; totalHeadcount: number };

export type EmployeeStatus = "PROBATION" | "ACTIVE" | "ON_LEAVE" | "TERMINATED";
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERN";

export type Employee = {
  id: string; code: string; fullName: string; workEmail: string | null; workPhone: string | null; userId: string | null;
  departmentId: string | null; departmentName: string | null; positionId: string | null; positionName: string | null;
  branchId: string | null; managerId: string | null; managerName: string | null; employmentType: EmploymentType;
  status: EmployeeStatus; hireDate: string; terminationDate: string | null; version: number; createdAt: string; updatedAt: string;
};

export type EmployeePrivate = {
  gender: "MALE" | "FEMALE" | "OTHER" | null; dateOfBirth: string | null; personalEmail: string | null;
  personalPhone: string | null; address: string | null; nationalId: string | null; bankName: string | null;
  bankAccount: string | null; emergencyContactName: string | null; emergencyContactPhone: string | null;
};

export type EmployeeDetail = {
  employee: Employee; privateInfo: EmployeePrivate | null; privateAccess: "NONE" | "READ" | "WRITE"; self: boolean; canEdit: boolean;
};

export type AttendanceRecord = {
  id: string; employeeId: string; employeeCode: string | null; employeeName: string | null; workDate: string;
  checkInAt: string | null; checkOutAt: string | null; status: "PRESENT" | "LATE" | "ABSENT"; source: "SELF" | "MANUAL";
  workedMinutes: number | null; note: string | null; version: number;
};

export type DayOfWeek = "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";

export type WorkSchedule = {
  workStart: string; workEnd: string; lateGraceMinutes: number; workDays: DayOfWeek[]; timezone: string; version: number;
};

export type MyAttendance = { today: AttendanceRecord | null; todayDate: string; records: AttendanceRecord[]; schedule: WorkSchedule };

export type AttendanceSummaryRow = {
  employeeId: string; employeeCode: string; employeeName: string; present: number; late: number; absent: number;
  workedMinutes: number; workingDays: number;
};

export type Holiday = { id: string; date: string; name: string };

export type LeaveType = {
  id: string; code: string; name: string; paid: boolean; annualQuota: number | null; status: "ACTIVE" | "INACTIVE"; version: number;
};

export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type LeaveRequest = {
  id: string; employeeId: string; employeeCode: string | null; employeeName: string | null; leaveTypeId: string;
  leaveTypeName: string | null; paid: boolean; startDate: string; endDate: string; halfDay: boolean; days: number;
  reason: string | null; status: LeaveStatus; decidedByName: string | null; decidedAt: string | null; decisionNote: string | null;
  createdAt: string; canDecide: boolean; canCancel: boolean; version: number;
};

export type LeaveBalance = {
  leaveTypeId: string; code: string; name: string; paid: boolean; annualQuota: number | null; approved: number;
  pending: number; remaining: number | null;
};

export type PayrollStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "PAID";

export type PayrollRun = {
  id: string; name: string; periodStart: string; periodEnd: string; status: PayrollStatus; paidDaysSource: "FULL" | "ATTENDANCE";
  currency: string; standardDays: number; totalGross: number; totalInsurance: number; totalTax: number; totalNet: number;
  employeeCount: number; createdBy: string | null; submittedBy: string | null; submittedByName: string | null; submittedAt: string | null;
  approvedBy: string | null; approvedByName: string | null; approvedAt: string | null; paidAt: string | null;
  rejectionNote: string | null; version: number; createdAt: string;
};

export type PayrollLine = {
  id: string; employeeId: string; employeeCode: string; employeeName: string; baseSalary: number; allowance: number;
  nonTaxableAllowance: number; standardDays: number; paidDays: number; earnedBase: number; bonus: number; otherDeduction: number;
  gross: number; insuranceBase: number; insurance: number; dependents: number; taxableIncome: number; incomeTax: number;
  net: number; note: string | null; version: number;
};

export type PayrollRunDetail = {
  run: PayrollRun; lines: PayrollLine[]; missingCompensation: { employeeId: string; employeeCode: string; employeeName: string }[];
};

export type Compensation = {
  baseSalary: number; allowance: number; nonTaxableAllowance: number; insuranceSalary: number | null; dependents: number;
  effectiveFrom: string; version: number;
};
export type CompensationRow = {
  employeeId: string; employeeCode: string; employeeName: string; employeeStatus: EmployeeStatus; compensation: Compensation | null;
};

export type TaxBracket = { upTo: number | null; rate: number };
export type PayrollPolicy = {
  employeeInsuranceRate: number; insuranceSalaryCap: number | null; personalDeduction: number; dependentDeduction: number;
  taxBrackets: TaxBracket[]; version: number;
};

export type Payslip = {
  runId: string; runName: string; periodStart: string; periodEnd: string; runStatus: PayrollStatus; currency: string; line: PayrollLine;
};

export type KpiStatus = "DRAFT" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type KpiGoal = {
  id: string; employeeId: string; employeeCode: string | null; employeeName: string | null; period: string; title: string;
  description: string | null; unit: string | null; target: number; actual: number; weight: number;
  direction: "HIGHER_IS_BETTER" | "LOWER_IS_BETTER"; status: KpiStatus; achievement: number; canEdit: boolean;
  canCheckIn: boolean; version: number; updatedAt: string;
};
export type KpiCheckIn = { id: string; value: number; note: string | null; createdByName: string | null; createdAt: string };
export type KpiScoreRow = {
  employeeId: string; employeeCode: string; employeeName: string; goals: number; totalWeight: number; score: number | null;
};
export type MyKpi = { period: string; goals: KpiGoal[]; score: number | null };

export type ProjectStatus = "PLANNING" | "ACTIVE" | "ON_HOLD" | "COMPLETED" | "CANCELLED";
export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type ProjectRole = "NONE" | "VIEWER" | "MEMBER" | "MANAGER";

export type Project = {
  id: string; code: string; name: string; description: string | null; status: ProjectStatus; priority: Priority;
  startDate: string | null; dueDate: string | null; departmentId: string | null; departmentName: string | null;
  ownerUserId: string; ownerName: string | null; taskTotal: number; taskDone: number; progress: number; myRole: ProjectRole;
  version: number; createdAt: string; updatedAt: string;
};

export type ProjectMember = {
  userId: string; fullName: string | null; email: string | null; role: Exclude<ProjectRole, "NONE">; owner: boolean; active: boolean;
};
export type Milestone = {
  id: string; name: string; description: string | null; dueDate: string; status: "OPEN" | "DONE"; completedAt: string | null; version: number;
};

export type TaskStatus = "TODO" | "IN_PROGRESS" | "IN_REVIEW" | "DONE" | "CANCELLED";
export const TASK_STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", "CANCELLED"];
export type Person = { userId: string; fullName: string | null };

export type TaskCard = {
  id: string; projectId: string; key: string; number: number; parentId: string | null; title: string; status: TaskStatus;
  priority: Priority; startDate: string | null; dueDate: string | null; overdue: boolean; assignees: Person[];
  subtaskCount: number; subtaskDone: number; checklistTotal: number; checklistDone: number; position: number; version: number;
};

export type TaskRef = { id: string; key: string; title: string; status: TaskStatus };

export type TaskDetail = {
  task: TaskCard; description: string | null; estimateHours: number | null; createdBy: Person | null; completedAt: string | null;
  createdAt: string; updatedAt: string; projectName: string; myRole: ProjectRole;
  checklist: { id: string; content: string; done: boolean; position: number; version: number }[];
  subtasks: TaskCard[]; dependsOn: TaskRef[]; blocks: TaskRef[]; parent: TaskRef | null;
  permissions: { canEdit: boolean; canDelete: boolean; canComment: boolean; canAssign: boolean; allowedStatuses: TaskStatus[] };
};

export type Board = {
  projectId: string; projectCode: string; projectName: string; myRole: ProjectRole; closed: boolean;
  columns: { status: TaskStatus; tasks: TaskCard[] }[];
};

export type TaskComment = {
  id: string; author: Person | null; body: string; edited: boolean; mine: boolean; createdAt: string; updatedAt: string;
};
export type TaskActivity = { id: string; actor: Person | null; type: string; details: string; createdAt: string };
