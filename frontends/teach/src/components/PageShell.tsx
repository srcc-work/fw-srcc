import type { ReactNode } from "react";
import { PageHeading } from "@/components/nav/PageHeading";

/** Page title, its buttons, and the page. The scroll belongs to the dashboard layout's
 * <main>: do not add overflow here. */
export function PageShell({ title, actions, children }: { title: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode }) {
    return (
        <div className="flex w-full flex-col">
            <PageHeading title={title} actions={actions} />
            <div className="relative flex-1 overflow-x-hidden">{children}</div>
        </div>
    );
}
