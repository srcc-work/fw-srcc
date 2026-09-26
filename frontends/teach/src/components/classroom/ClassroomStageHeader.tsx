"use client";

import type { ReactNode } from "react";

interface ClassroomStageHeaderProps {
    title: string;
    /** Full text for the native tooltip (e.g. "Class - Teacher: Name"). */
    titleHint?: string;
    /** Formatted elapsed time, e.g. "12:04". */
    elapsed?: string;
    /** Solid red LIVE chip beside the title. */
    live?: boolean;
    /** Solid red REC chip (teacher side, only while a recording is running). */
    recording?: boolean;
    /** Extra inline items after the chips (network diagnosis, view switch). */
    meta?: ReactNode;
    /** Right-aligned actions (fullscreen, rotate). */
    actions?: ReactNode;
}

export default function ClassroomStageHeader({ title, titleHint, elapsed, live, recording, meta, actions }: ClassroomStageHeaderProps) {
    return (
        <div className="flex items-center gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-bold text-sm sm:text-base truncate max-w-[180px] sm:max-w-[320px] text-[#11224E] dark:text-white" title={titleHint ?? title}>
                    {title}
                </h1>
                {live && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        Live
                    </span>
                )}
                {recording && (
                    <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-white" />
                        Recording
                    </span>
                )}
                {elapsed && (
                    <span className="font-mono text-[11px] font-bold tabular-nums rounded-md bg-slate-200 dark:bg-[#1D3163] px-1.5 py-0.5 text-slate-700 dark:text-white shrink-0">
                        {elapsed}
                    </span>
                )}
                {meta}
            </div>
            {actions && <div className="flex items-center gap-1.5">{actions}</div>}
        </div>
    );
}
