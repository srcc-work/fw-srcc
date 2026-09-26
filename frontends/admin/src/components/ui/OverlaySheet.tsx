"use client";

import type { ReactNode } from "react";

interface OverlaySheetProps {
    title: ReactNode;
    /** Small line under the title (e.g. class or question). */
    subtitle?: ReactNode;
    /** Omit for blocking sheets that must not be dismissed (e.g. exit wait). */
    onClose?: () => void;
    footer?: ReactNode;
    children: ReactNode;
}

/** Sheet for in-classroom overlays that mount conditionally (poll answer,
 * poll results, exit wait). Same visual language as `ui/Modal` - right-anchored,
 * full height, flat header strip - but renders unconditionally so callers keep
 * their own open/auto-close logic. */
export function OverlaySheet({ title, subtitle, onClose, footer, children }: OverlaySheetProps) {
    return (
        <div className="fixed inset-0 z-[9999] flex justify-end bg-[#11224E]/70">
            <aside
                role="dialog"
                aria-modal="true"
                aria-label={typeof title === "string" ? title : undefined}
                className="flex h-full w-[440px] max-w-full flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
                <header className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                    <div className="min-w-0">
                        <h2 className="text-lg font-semibold text-[#11224E] dark:text-white">{title}</h2>
                        {subtitle && <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{subtitle}</p>}
                    </div>
                    {onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-[#11224E] hover:text-[#11224E] dark:border-slate-700 dark:text-slate-300"
                        >
                            Close
                        </button>
                    )}
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">{children}</div>
                {footer && <footer className="shrink-0 border-t border-slate-200 px-6 py-4 dark:border-slate-800">{footer}</footer>}
            </aside>
        </div>
    );
}
