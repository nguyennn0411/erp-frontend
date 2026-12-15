import { TasksView } from "@/features/workflow/tasks-view";

export default function Page() {
  return <TasksView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
