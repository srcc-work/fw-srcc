import type { ReactNode } from "react";
import { Mascot, type MascotPose } from "@/components/mascot/Mascot";

export interface EmptyStateProps {
    icon?: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
    className?: string;
    pose?: MascotPose;
}

/** What a list says when there is nothing in it, and what to do next. */
export function EmptyState({ icon, title, description, action, className = "", pose = "read" }: EmptyStateProps) {
    return (
        <div className={`flex flex-col items-center justify-center gap-4 rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center dark:border-slate-800 dark:bg-slate-900 ${className}`}>
            <div className="relative">
                <Mascot pose={pose} size={104} />
                {icon && <span className="absolute -bottom-1 -right-3 flex size-9 items-center justify-center rounded-xl bg-[#F87B1B] text-white [&>svg]:size-[18px]">{icon}</span>}
            </div>
            <div>
                <p className="text-base font-semibold text-[#11224E] dark:text-white">{title}</p>
                {description && <p className="mx-auto mt-1 max-w-[380px] text-sm text-slate-500 dark:text-slate-400">{description}</p>}
            </div>
            {action}
        </div>
    );
}
