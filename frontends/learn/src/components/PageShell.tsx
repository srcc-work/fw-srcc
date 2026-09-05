import { ReactNode } from "react";

interface PageShellProps {
    title: ReactNode;
    icon?: ReactNode;
    leftActions?: ReactNode;
    actions?: ReactNode;
    children: ReactNode;
}

export function PageShell({ title, icon, leftActions, actions, children }: PageShellProps) {
    return (
        <div className="flex flex-col h-full w-full">
            {/* Page Top Bar */}
            <div className={`min-h-[4rem] h-auto py-3 md:py-0 md:min-h-[4rem] px-4 md:px-6 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex-col sm:flex-row sm:items-center justify-between shrink-0 gap-3 ${actions || leftActions ? 'flex' : 'hidden md:flex'}`}>
                <div className="flex items-center gap-3 min-w-0">
                    {leftActions}
                    <div className="hidden md:flex items-center gap-3 min-w-0">
                        {icon && (
                            <div className="text-sky-600 dark:text-sky-400 shrink-0">
                                {icon}
                            </div>
                        )}
                        <h1 className="text-xl font-bold text-slate-900 dark:text-white truncate">
                            {title}
                        </h1>
                    </div>
                </div>
                {actions && (
                    <div className="flex items-center justify-start sm:justify-end gap-2 md:gap-3 flex-wrap w-full sm:w-auto">
                        {actions}
                    </div>
                )}
            </div>

            {/* Full Bleed Content Area */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden relative">
                {children}
            </div>
        </div>
    );
}
