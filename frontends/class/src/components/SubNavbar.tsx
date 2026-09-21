import { ReactNode } from "react";

interface SubNavbarProps {
    /** Page-level view tabs, e.g. <Tabs .../> from ui/FormFields. */
    tabs?: ReactNode;
    /** Filters/buttons that used to live in PageShell's removed top bar. */
    actions?: ReactNode;
}

/** Contextual sub-nav strip a page renders as the first thing inside
 * PageShell's children - replaces the old title+icon top bar. Sticks to
 * the top of the page's own scroll area (not the viewport) since
 * PageShell is the sole scroll owner. */
export function SubNavbar({ tabs, actions }: SubNavbarProps) {
    if (!tabs && !actions) return null;
    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 md:px-6 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-10">
            {tabs && <div className="min-w-0 overflow-x-auto">{tabs}</div>}
            {actions && (
                <div className="flex items-center justify-start sm:justify-end gap-2 flex-wrap w-full sm:w-auto">
                    {actions}
                </div>
            )}
        </div>
    );
}
