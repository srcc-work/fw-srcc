"use client";
import { CalendarTime } from "@tailgrids/icons";
import { LiveScheduleViewer } from "@/components/LiveScheduleViewer";

// The viewer itself now lives on the Dashboard home page (below the stat
// tiles) so admin sees live classes without navigating away - this route
// stays alive only because classroom/[classId]'s observer-exit flow still
// routes back to it (`router.push("/schedule")`).
export default function AdminSchedulePage() {
    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1200px] mx-auto">
                <LiveScheduleViewer />
            </div>
        </div>
    );
}
