import type { ReactNode } from "react";
import { Badge as TgBadge } from "@/components/tailgrids/core/badge";

type BadgeVariant = "orange" | "navy" | "slate" | "success";

// Real TailGrid Badge (src/components/tailgrids/core/badge.tsx, installed via
// `npx @tailgrids/cli add badge`) - tokens in globals.css are forced solid+white
// per color (locked "no duotone" rule), so this is a straight variant->color map.
const VARIANT_TO_TG_COLOR: Record<BadgeVariant, "orange" | "blue" | "gray" | "success"> = {
    orange: "orange",
    navy: "blue",
    slate: "gray",
    success: "success",
};

export function Badge({
    variant = "orange",
    children,
    className = "",
}: {
    variant?: BadgeVariant;
    children: ReactNode;
    className?: string;
}) {
    return (
        <TgBadge color={VARIANT_TO_TG_COLOR[variant]} size="md" className={`rounded-full ${className}`}>
            {children}
        </TgBadge>
    );
}
