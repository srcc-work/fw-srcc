import Link from "next/link";
import type { ReactNode } from "react";
import { Tilt } from "@/components/three/Tilt";
import { AnimatedNumber } from "./AnimatedNumber";

export interface StatTileProps {
    label: ReactNode;
    value: ReactNode;
    hint?: ReactNode;
    icon?: ReactNode;
    trend?: { label: string; positive?: boolean };
    title?: string;
    href?: string;
    onClick?: () => void;
    children?: ReactNode;
    className?: string;
}

/** One figure on a raised card that leans towards the pointer. The only stat card in the
 * portals (identical file in teach, class and admin): every strip of figures is made of it. */
export function StatTile({ label, value, hint, icon, trend, title, href, onClick, children, className = "" }: StatTileProps) {
    const body = (
        <>
            <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                    <span className="block text-[13px] font-medium leading-snug text-slate-500 dark:text-slate-400">{label}</span>
                    <span className="mt-1.5 flex items-baseline gap-2">
                        <span className="whitespace-nowrap text-[22px] font-bold leading-none sm:text-[26px] tabular-nums text-[#11224E] dark:text-white">
                            {typeof value === "string" || typeof value === "number" ? <AnimatedNumber value={value} /> : value}
                        </span>
                        {trend && <span className={`shrink-0 text-xs font-bold ${trend.positive === false ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"}`}>{trend.label}</span>}
                    </span>
                </span>
                {icon && <span className="depth-tile tilt-lift hidden size-10 sm:flex shrink-0 items-center justify-center rounded-xl bg-[#11224E] text-white dark:bg-[#F87B1B] [&>svg]:size-[18px]">{icon}</span>}
            </span>
            {hint && <span className="mt-2 block text-xs leading-snug sm:truncate text-slate-500 dark:text-slate-400">{hint}</span>}
            {children && <span className="mt-3 block">{children}</span>}
        </>
    );
    const box = `block h-full w-full rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-slate-800 dark:bg-slate-900 sm:p-5 ${href || onClick ? "transition-colors hover:border-[#11224E] dark:hover:border-[#F87B1B]" : ""}`;
    return (
        <Tilt className={`raise min-w-0 rounded-2xl ${className}`}>
            {href ? <Link href={href} title={title} className={box}>{body}</Link>
                : onClick ? <button type="button" onClick={onClick} title={title} className={`${box} flex flex-col items-stretch justify-start`}>{body}</button>
                : <div title={title} className={box}>{body}</div>}
        </Tilt>
    );
}

/** Cards wrap by themselves; two per row on phones. */
export function StatGrid({ children, min = 200, className = "" }: { children: ReactNode; min?: number; className?: string }) {
    return <div className={`stat-grid gap-3 sm:gap-4 ${className}`} style={{ ["--stat-min" as string]: `${min}px` }}>{children}</div>;
}
