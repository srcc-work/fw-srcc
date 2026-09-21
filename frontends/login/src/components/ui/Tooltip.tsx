"use client";

/** Plain CSS-only tooltip - wraps a trigger, shows a small label on hover/focus. */
export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <span className="relative inline-flex group/tooltip">
            {children}
            <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover/tooltip:opacity-100 z-50"
            >
                {label}
            </span>
        </span>
    );
}
