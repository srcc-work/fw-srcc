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
        <div className="sticky top-0 z-10 mx-auto flex w-full max-w-[1280px] flex-col justify-between gap-3 bg-[var(--surface)] px-4 pt-4 pb-3 sm:flex-row sm:items-center sm:px-6">
            {tabs && <div className="min-w-0 overflow-x-auto">{tabs}</div>}
            {actions && (
                <div className="flex items-center justify-start sm:justify-end gap-2 flex-wrap w-full sm:ml-auto sm:w-auto">
                    {actions}
                </div>
            )}
        </div>
    );
}
