import { ReactNode } from "react";

interface PageShellProps {
    children: ReactNode;
}

/** Sole scroll owner for dashboard page content - no title/icon bar (that's
 * the top navbar's job now), pages render their own toolbars/tabs/filters
 * as the first thing inside children instead. */
export function PageShell({ children }: PageShellProps) {
    return (
        <div className="flex flex-col h-full w-full">
            <div className="flex-1 overflow-y-auto overflow-x-hidden relative">
                {children}
            </div>
        </div>
    );
}
