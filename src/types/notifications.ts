export type Notice = {
  id: string; seq: number; kind: string; subjectType: "workflow_task" | "workflow_product" | null; subjectId: string | null;
  params: Record<string, string>; createdAt: string; read: boolean;
};
