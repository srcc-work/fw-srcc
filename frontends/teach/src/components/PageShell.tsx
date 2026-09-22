import { ReactNode } from "react";

interface PageShellProps {
    title: ReactNode;
    icon?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
}

/** Scroll ownership belongs to the dashboard layout's <main> - do not add
 * overflow-y-auto here, it would create a nested double scroll container. */
export function PageShell({ title, icon, actions, children }: PageShellProps) {
    return (
        <div className="flex flex-col w-full">
            {/* Page Top Bar */}
            <div className="h-16 px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                    {icon && (
                        <div className="text-[#11224E] dark:text-orange-400">
                            {icon}
                        </div>
                    )}
                    <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                        {title}
                    </h1>
                </div>
                {actions && (
                    <div className="flex items-center gap-3">{actions}</div>
                )}
            </div>

            {/* Full Bleed Content Area */}
            <div className="flex-1 overflow-x-hidden relative">
                {children}
            </div>
        </div>
    );
}
