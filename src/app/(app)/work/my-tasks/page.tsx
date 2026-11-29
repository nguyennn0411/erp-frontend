import { MyTasksView } from "@/features/projects/projects-view";

export default function Page() {
  return <MyTasksView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
