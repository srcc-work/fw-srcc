"use client";

import { Badge, Tooltip } from "@mantine/core";

export function AccountStatusBadge({
    isBanned,
    suspendedUntil,
}: {
    isBanned?: boolean;
    suspendedUntil?: string | null;
}) {
    if (isBanned) {
        return (
            <Badge color="red" variant="light" size="sm">
                Banned
            </Badge>
        );
    }
    if (suspendedUntil && new Date(suspendedUntil).getTime() > Date.now()) {
        return (
            <Tooltip label={`Until ${new Date(suspendedUntil).toLocaleString()}`}>
                <Badge color="yellow" variant="light" size="sm">
                    Suspended
                </Badge>
            </Tooltip>
        );
    }
    return (
        <Badge color="teal" variant="light" size="sm">
            Active
        </Badge>
    );
}
