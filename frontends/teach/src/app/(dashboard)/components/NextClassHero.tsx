"use client";
import { classPlace } from "@/lib/format";
import Link from "next/link";
import { Download1 } from "@tailgrids/icons";
import { BAND_BUTTON, BAND_BUTTON_LINE, WelcomeBand } from "@/components/ui/WelcomeBand";
import type { ClassItem } from "@/modules/teacher/TeacherContext";

interface NextClassHeroProps {
    firstName: string;
    /** The class that is live now, or the soonest scheduled one. */
    focus: ClassItem | null;
    isLive: boolean;
    now: number;
    onJoin: (id: string, title?: string) => void;
    onExport: () => void;
    exportDisabled: boolean;
}

function untilLabel(start: Date, now: number) {
    const mins = Math.round((start.getTime() - now) / 60000);
    if (mins <= 0) return "Starting now";
    if (mins < 60) return `Starts in ${mins} min`;
    if (mins < 60 * 24) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m ? `Starts in ${h}h ${m}m` : `Starts in ${h}h`;
    }
    return start.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short" });
}

/** Greeting plus the one class that matters right now. */
export function NextClassHero({ firstName, focus, isLive, now, onJoin, onExport, exportDisabled }: NextClassHeroProps) {
    const start = focus ? new Date(focus.scheduledFor) : null;
    const timeLabel = start
        ? focus?.startTime || start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        : null;
    const duration = focus ? Number(focus.duration) || 60 : 0;

    const exportButton = (
        <button type="button" onClick={onExport} disabled={exportDisabled} className={`${BAND_BUTTON_LINE} disabled:cursor-not-allowed disabled:opacity-50`}>
            <Download1 size={14} /> Export report
        </button>
    );

    if (!focus || !start) {
        return (
            <WelcomeBand name={firstName} scene="books" actions={<><Link href="/schedule" className={BAND_BUTTON}>Open schedule</Link>{exportButton}</>}>
                <p className="text-lg text-white/90">No classes coming up.</p>
            </WelcomeBand>
        );
    }
    const place = classPlace(focus);
    return (
        <WelcomeBand
            name={firstName}
            scene="books"
            actions={<>
                {isLive
                    ? <button type="button" onClick={() => onJoin(focus.classId || focus.id, focus.title)} className={BAND_BUTTON}>{place ? "Take attendance" : "Join room"}</button>
                    : <Link href="/schedule" className={BAND_BUTTON}>Open schedule</Link>}
                {exportButton}
            </>}
        >
            <div>
                <p className="flex items-center gap-2 text-sm text-white/80">
                    {isLive ? <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">Live now</span> : `Next class: ${untilLabel(start, now)}`}
                </p>
                <p className="mt-1 break-words text-xl font-bold sm:text-2xl">{focus.subject || focus.title}</p>
                <p className="mt-1 text-sm text-white/80">{[focus.subject ? focus.title : null, timeLabel, `${duration} min`, place].filter(Boolean).join(", ")}</p>
            </div>
        </WelcomeBand>
    );
}
