/** Operations workflow API types (mirror the backend records). */

export type WfDepartment = "RND" | "CNT" | "IMV" | "WEB" | "ADS" | "FUL" | "SYS";
export type WfRole = "GD" | "QL" | "CT" | "DES" | "VE" | "WEB" | "ADS" | "RND" | "FF";
export type WfStatus = "TODO" | "IN_PROGRESS" | "QC_PENDING" | "REVISION" | "APPROVED" | "DONE" | "BLOCKED" | "CANCELLED";
export type WfAction = "START" | "SUBMIT" | "BLOCK" | "UNBLOCK" | "QC" | "APPROVE" | "RECEIVE" | "EDIT" | "CANCEL";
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

export type WfProductRow = {
  id: string; code: string; name: string; ownerName: string | null; targetLaunch: string | null; c2Status: "PENDING" | "SUBMITTED" | "HANDOFF_COMPLETE";
  c2Ok: number; openQuestions: number; stage: "RND_HANDOFF" | "BUILD" | "PUBLISH_CHECK" | "ADS_READY"; tasks: number; done: number; blocked: number; overdue: number;
};

export type WfProductDetail = {
  product: WfProductRow; erpProductId: string | null; erpProductName: string | null; skuCount: number; ownerUserId: string | null; note: string | null;
  items: { itemNo: number; status: "OK" | "MISSING" | "NA"; note: string | null; updatedByName: string | null; updatedAt: string; editable: boolean }[];
  questions: { id: string; question: string; askedTo: string; askedByName: string | null; askedAt: string; answer: string | null; answeredByName: string | null;
    answeredAt: string | null }[];
  missing: string[]; submittedByName: string | null; submittedAt: string | null; approvedByName: string | null; approvedAt: string | null;
  webEligible: boolean; adsEligible: boolean; c3Evidence: string | null; tasks: WfTask[];
  canSubmit: boolean; canApprove: boolean; canReopen: boolean; canGoLive: boolean; version: number;
};
