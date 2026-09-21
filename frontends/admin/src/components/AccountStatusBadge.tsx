"use client";

import { colors } from "@/theme/tokens";
import { Tooltip } from "@/components/ui/Tooltip";

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
    return (
        <span
            className="inline-flex items-center text-xs font-medium rounded-full px-2 py-0.5 text-white"
            style={{ backgroundColor: color }}
        >
            {children}
        </span>
    );
}

export function AccountStatusBadge({
    isBanned,
    suspendedUntil,
}: {
    isBanned?: boolean;
    suspendedUntil?: string | null;
}) {
    if (isBanned) {
        return <Badge color={colors.danger}>Banned</Badge>;
    }
    if (suspendedUntil && new Date(suspendedUntil).getTime() > Date.now()) {
        return (
            <Tooltip label={`Until ${new Date(suspendedUntil).toLocaleString()}`}>
                <Badge color="#CA8A04">Suspended</Badge>
            </Tooltip>
        );
    }
    return <Badge color={colors.success}>Active</Badge>;
}
