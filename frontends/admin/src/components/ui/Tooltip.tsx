"use client";

import { Tooltip as TgTooltip, TooltipTrigger, TooltipContent } from "@/components/tailgrids/core/tooltip";

/** Real TailGrid Tooltip (Floating UI positioning, portal-rendered) - keeps
 * the old single-component `<Tooltip label="...">{children}</Tooltip>` API. */
export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <TgTooltip>
            <TooltipTrigger asChild>
                <span className="inline-flex">{children}</span>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </TgTooltip>
    );
}
