import { ReactNode } from "react";

interface PageShellProps {
    children: ReactNode;
}

/** No title/icon bar (that's the top navbar's job now), pages render their
 * own toolbars/tabs/filters as the first thing inside children instead.
 * Scroll ownership belongs to the dashboard layout's <main> - do not add
 * overflow-y-auto here, it would create a nested double scroll container. */
export function PageShell({ children }: PageShellProps) {
    return (
        <div className="flex flex-col w-full">
            <div className="flex-1 overflow-x-hidden relative">
                {children}
            </div>
        </div>
    );
}
