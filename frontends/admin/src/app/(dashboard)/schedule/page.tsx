"use client";
import { IconCalendarTime } from "@tabler/icons-react";
import { PageShell } from "@/components/PageShell";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";
import { LiveScheduleViewer } from "@/components/LiveScheduleViewer";

// The viewer itself now lives on the Dashboard home page (below the stat
// tiles) so admin sees live classes without navigating away — this route
// stays alive only because classroom/[classId]'s observer-exit flow still
// routes back to it (`router.push("/schedule")`).
export default function AdminSchedulePage() {
    return (
        <PageShell title="Schedule" icon={<IconCalendarTime size={20} />}>
            <div className="relative overflow-hidden">
                <GradientMesh variant="subtle" />
                <div className="relative z-10 flex-1 p-6 w-full max-w-[1200px] mx-auto">
                    <LiveScheduleViewer />
                </div>
            </div>
        </PageShell>
    );
}
