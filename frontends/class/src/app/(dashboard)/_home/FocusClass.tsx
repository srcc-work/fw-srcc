"use client";
import { classPlace } from "@/lib/format";
import { Video } from "@tailgrids/icons";
import Link from "next/link";
import { BAND_BUTTON, BAND_BUTTON_LINE, WelcomeBand } from "@/components/ui/WelcomeBand";
import type { ClassItem } from "@/modules/student/StudentContext";

interface FocusClassProps {
    name: string;
    note: string;
    item: ClassItem | null;
    isLive: boolean;
    now: number;
    onJoin: (classId: string) => void;
    onOpenTeacher: (teacherId: string) => void;
}

function formatClock(iso: string) {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function untilLabel(iso: string, now: number) {
    const mins = Math.round((new Date(iso).getTime() - now) / 60000);
    if (mins <= 0) return "Starting now";
    if (mins < 60) return `Starts in ${mins} min`;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `Starts in ${h}h${m ? ` ${m}m` : ""}`;
}

/** Greeting plus the next class today. Join appears once the room is open. */
export function FocusClass({ name, note, item, isLive, now, onJoin, onOpenTeacher }: FocusClassProps) {
    const schedule = <Link href="/schedule" className={BAND_BUTTON_LINE}>Full schedule</Link>;
    if (!item) {
        return (
            <WelcomeBand name={name} scene="books" actions={<><Link href="/exercises" className={BAND_BUTTON}>Practise with a test</Link>{schedule}</>}>
                <p className="text-lg text-white/90">No more classes today. <span className="block text-sm text-white/75">{note}</span></p>
            </WelcomeBand>
        );
    }
    const teacherId = (item as any).teacherId as string | undefined;
    const place = classPlace(item);
    return (
        <WelcomeBand
            name={name}
            scene="books"
            actions={<>
                {isLive && !place && <button type="button" onClick={() => onJoin(item.classId || item.id)} className={BAND_BUTTON}><Video size={16} /> Join room</button>}
                {schedule}
            </>}
        >
            <div>
                <p className="text-sm text-white/80">
                    {isLive ? <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">Live now</span> : `Next class: ${untilLabel(item.scheduledFor, now)}`}
                </p>
                <p className="mt-1 break-words text-xl font-bold sm:text-2xl">{item.subject || item.title}</p>
                <p className="mt-1 text-sm text-white/80">
                    {[item.subject ? item.title : null, (item as any).startTime || formatClock(item.scheduledFor), place].filter(Boolean).join(", ")}
                    {item.teacherName && <>, with {teacherId ? <button type="button" onClick={() => onOpenTeacher(teacherId)} className="font-semibold text-white underline underline-offset-4">{item.teacherName}</button> : item.teacherName}</>}
                </p>
                <p className="mt-1 text-sm text-white/70">{!isLive && !place ? "The room opens 15 minutes before the start. " : ""}{note}</p>
            </div>
        </WelcomeBand>
    );
}
