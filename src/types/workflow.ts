/** Operations workflow API types (mirror the backend records). */

export type WfDepartment = "RND" | "CNT" | "IMV" | "WEB" | "ADS" | "FUL" | "SYS";
export type WfRole = "GD" | "QL" | "CT" | "DES" | "VE" | "WEB" | "ADS" | "RND" | "FF";
export type WfStatus = "TODO" | "IN_PROGRESS" | "QC_PENDING" | "REVISION" | "APPROVED" | "DONE" | "BLOCKED" | "CANCELLED";
export type WfAction = "START" | "SUBMIT" | "BLOCK" | "UNBLOCK" | "QC" | "APPROVE" | "RECEIVE" | "HANDOFF" | "EDIT" | "CANCEL";
export type WfDecision = "APPROVED" | "REVISION_REQUIRED" | "ON_HOLD" | "REJECTED";

export type WfMember = { userId: string; name: string | null; roleCode: WfRole; department: WfDepartment; canReview: boolean; canApprove: boolean; active: boolean };
export type WfTeam = { members: WfMember[]; me: WfMember | null; singleApprover: boolean };

export type WfTask = {
  id: string; number: string; productId: string | null; productCode: string | null; department: WfDepartment; name: string; sopRef: string;
  taskType: string; priority: "P1" | "P2" | "P3" | "P4"; assigneeId: string; assigneeName: string | null; reviewerId: string; reviewerName: string | null;
  approverId: string | null; approverName: string | null; startDate: string; deadline: string; deadlineFlag: "OVERDUE" | "DUE_SOON" | null; status: WfStatus;
  dependsOnId: string | null; dependsOnNumber: string | null; dependsOnStatus: WfStatus | null; blockedKind: "C2" | "TASK" | "EXTERNAL" | null;
  blockedReason: string | null; outputLink: string | null; outputVersion: string | null; qcResult: "PENDING" | "PASS" | "FAIL"; revisionCount: number;
  completedOn: string | null; onTime: boolean | null; notes: string | null; actions: WfAction[]; version: number;
};

export type WfQcLog = {
  id: string; number: string; taskId: string; taskNumber: string; taskName: string; level: "SELF_QC" | "LEADER_QC" | "APPROVAL" | "RECEIVER_ACCEPTANCE";
  attempt: number; versionRef: string; performerName: string | null; reviewerName: string | null; checklist: string | null; critical: number; major: number;
  minor: number; result: "PASS" | "PASS_WITH_MINOR" | "FAIL"; decision: WfDecision | null; comments: string | null; evidence: string | null; createdAt: string;
};

export type WfTaskDetail = { task: WfTask; logs: WfQcLog[]; dependents: WfTask[] };
export type WfQueue = { toReview: WfTask[]; toApprove: WfTask[]; toReceive: WfTask[] };

export type WfHandoffCode = "H01" | "H02" | "H03" | "H04" | "H05" | "H06" | "H07" | "H08" | "H09" | "H10" | "H11" | "H12";
export type WfHandoff = {
  id: string; number: string; taskId: string; taskNumber: string; taskName: string; productCode: string | null; code: WfHandoffCode; fromDepartment: WfDepartment;
  toDepartment: WfDepartment; senderId: string; senderName: string | null; receiverId: string; receiverName: string | null; attempt: number; versionRef: string;
  link: string; quantity: string; limitations: string; dueDate: string; overdue: boolean; status: "SENT" | "ACCEPTED" | "RETURNED" | "SUPERSEDED" | "WITHDRAWN";
  comments: string | null; sentAt: string; decidedAt: string | null; needsResend: boolean; actions: ("ACCEPT" | "RETURN" | "RESEND" | "WITHDRAW")[];
};

export type WfSeverity = "CRITICAL" | "MAJOR" | "MINOR";
export type WfErrorCode = "MISSING_INPUT" | "WRONG_PRODUCT_DATA" | "WRONG_SHAPE" | "WRONG_COLOR" | "WRONG_PATTERN" | "TEXT_ERROR" | "EXTRA_OBJECT" | "UNVERIFIED_CLAIM"
  | "POLICY_RISK" | "COPYRIGHT_RISK" | "WRONG_PRICE" | "WRONG_SKU_VARIANT" | "BROKEN_LINK" | "NAMING_ERROR" | "WRONG_FOLDER" | "VERSION_OVERWRITE" | "FORMULA_ERROR"
  | "TRACKING_ERROR" | "PERMISSION_ISSUE" | "LATE_DELIVERY" | "SECURITY_INCIDENT" | "ACCOUNT_RESTRICTED" | "DATA_EXPOSURE" | "PHISHING" | "OTHER";
export type WfNewIssue = { errorCode: WfErrorCode; severity: WfSeverity; description: string };
export type WfIssueAction = "REPAIRED" | "START" | "RECHECK" | "ESCALATE" | "ASSIGN" | "WONT_FIX";
export type WfIssue = {
  id: string; number: string; taskId: string; taskNumber: string; taskName: string; department: WfDepartment; handoffId: string | null; asset: string | null;
  detectedAt: "SELF_QC" | "AI_QC" | "LEADER_QC" | "APPROVAL" | "HANDOFF" | "POST_LAUNCH"; detectedByName: string | null; detectedOn: string; errorCode: WfErrorCode;
  severity: WfSeverity; description: string; rootCause: string | null; repairAction: string | null; ownerId: string; ownerName: string | null; dueDate: string;
  overdue: boolean; daysOpen: number; escalation: "NONE" | "LEADER" | "DIRECTOR"; status: "OPEN" | "IN_REPAIR" | "READY_FOR_RECHECK" | "ESCALATED" | "CLOSED" | "WONT_FIX";
  recheckByName: string | null; recheckOn: string | null; recheckResult: "PASS" | "FAIL" | null; closedOn: string | null; note: string | null; actions: WfIssueAction[];
};

export type WfLaunch = "GO" | "GO_ORGANIC" | "HOLD" | "NO_GO";
export type WfC3Code = "M1" | "M2" | "M3" | "I1" | "I2" | "I3" | "I4" | "W1" | "W2" | "W3" | "W4" | "W5" | "W6" | "A1" | "A2" | "A3" | "A4" | "X1" | "X2";
export type WfC3Status = "PASS" | "FAIL" | "PENDING" | "NA";
export type WfC3Item = { code: WfC3Code; department: WfDepartment | null; status: WfC3Status; evidenceForm: string | null; evidence: string | null; note: string | null;
  checkedByName: string | null; checkedAt: string | null; editable: boolean };
export type WfC3 = {
  items: WfC3Item[]; webReady: boolean; adsReady: boolean; criticalIssues: string[]; preparedByName: string | null; preparedAt: string | null;
  webApprovedByName: string | null; webApprovedAt: string | null; adsApprovedByName: string | null; adsApprovedAt: string | null; decision: WfLaunch | null;
  reason: string | null; reviewDate: string | null; decidedByName: string | null; decidedAt: string | null; canSubmit: boolean; canApproveWeb: boolean;
  canApproveAds: boolean; canDecide: boolean;
};

export type WfWait = { kind: "C2" | "TASK" | "EXTERNAL" | "QC" | "APPROVAL" | "NOT_SENT" | "RECEIPT" | "ISSUE"; waiting: WfDepartment | null; on: WfDepartment | null;
  person: string | null; taskId: string; number: string; name: string; productCode: string | null; detail: string | null; due: string; overdue: boolean };
export type WfOverview = {
  today: string;
  totals: { open: number; overdue: number; dueSoon: number; blocked: number; waitingCheck: number; handoffsWaiting: number; handoffsOverdue: number; openIssues: number;
    criticalIssues: number; done: number; onTimePercent: number | null; averageRevisions: number | null };
  waits: WfWait[];
  departments: { department: WfDepartment; tasks: Partial<Record<WfStatus, number>>; overdue: number; toReceive: number; openIssues: number }[];
  products: WfProductRow[];
  people: { userId: string; name: string | null; roleCode: WfRole; department: WfDepartment; open: number; overdue: number; blocked: number; toCheck: number;
    toReceive: number; issues: number; done: number }[];
};

export type WfProductRow = {
  id: string; code: string; name: string; ownerName: string | null; targetLaunch: string | null; c2Status: "PENDING" | "SUBMITTED" | "HANDOFF_COMPLETE";
  c2Ok: number; openQuestions: number; stage: "RND_HANDOFF" | "BUILD" | "PUBLISH_CHECK" | "ADS_READY"; tasks: number; done: number; blocked: number; overdue: number;
  c3Ok: number; launchDecision: WfLaunch | null;
};

export type WfProductDetail = {
  product: WfProductRow; erpProductId: string | null; erpProductName: string | null; skuCount: number; ownerUserId: string | null; note: string | null;
  items: { itemNo: number; status: "OK" | "MISSING" | "NA"; note: string | null; updatedByName: string | null; updatedAt: string; editable: boolean }[];
  questions: { id: string; question: string; askedTo: string; askedByName: string | null; askedAt: string; answer: string | null; answeredByName: string | null;
    answeredAt: string | null }[];
  missing: string[]; submittedByName: string | null; submittedAt: string | null; approvedByName: string | null; approvedAt: string | null;
  webEligible: boolean; adsEligible: boolean; c3: WfC3; tasks: WfTask[];
  canSubmit: boolean; canApprove: boolean; canReopen: boolean; version: number;
};

export type WfChangeKind = "PRICE" | "SKU" | "SPEC" | "IMAGE" | "CONTENT";
export type WfImpact = "YES" | "CHECK" | "NO";
export type WfDataUser = { department: WfDepartment; people: string[]; uses: string[] };
export type WfChange = {
  id: string; number: string; productId: string; productCode: string; productName: string; sourceDepartment: WfDepartment; kind: WfChangeKind; description: string;
  oldValue: string; newValue: string; effectiveDate: string; versionRef: string; link: string | null; critical: boolean;
  status: "PROPOSED" | "APPROVED" | "REJECTED" | "WITHDRAWN"; authorName: string | null; createdAt: string; decidedByName: string | null; decidedAt: string | null;
  decisionNote: string | null; pending: number; actions: ("APPROVE" | "REJECT" | "WITHDRAW")[];
  parties: { department: WfDepartment; impact: WfImpact; note: string; assigneeName: string | null; deadline: string | null; taskId: string | null; taskNumber: string | null;
    taskStatus: WfStatus | null }[];
};

export type WfMetricStatus = "PROPOSED" | "MEASURING" | "APPROVED" | "RETIRED";
export type WfMetricUnit = "PERCENT" | "PER_DAY" | "COUNT" | "HOURS" | "DAYS" | "MINUTES" | "OTHER";
/** Value of one person (null: the whole team) in the week starting on that Monday; `log` only when it was typed in. */
export type WfMetricRow = {
  week: string; userId: string | null; name: string | null; value: number; sample: number; excluded: number; valid: boolean;
  log: { id: string; sourceRef: string; note: string | null; recordedBy: string | null; version: number } | null;
};
/** Percentages are fractions. `version` is null until somebody changes the metric. */
export type WfMetric = {
  code: string; sla: boolean; role: WfRole | null; team: boolean; unit: WfMetricUnit; direction: "MIN" | "MAX" | "TRACK"; automatic: boolean; target: number | null;
  status: WfMetricStatus; approvedBy: string | null; approvedAt: string | null; version: number | null; validWeeks: number; average: number | null;
  outcome: "MEET" | "BELOW" | "TRACK" | "NO_DATA"; canApprove: boolean; rows: WfMetricRow[];
};
export type WfMetricBoard = {
  weeks: string[]; minSample: number; minWeeks: number; all: boolean; canManage: boolean; isDirector: boolean; metrics: WfMetric[];
  late: { code: string; taskId: string; number: string; name: string; userId: string | null; person: string | null; value: number; target: number }[];
};
