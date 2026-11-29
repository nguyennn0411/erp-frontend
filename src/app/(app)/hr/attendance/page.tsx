import { AttendanceView } from "@/features/attendance/attendance-view";

export default function Page() {
  return <AttendanceView />;
}

/** Client-gated by the API session; see (app)/layout.tsx. */
export const instant = false;
