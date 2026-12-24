import type { ReactNode } from "react";
import { StatGrid, StatTile } from "./StatTile";

export interface StatCardProps {
    label: string;
    value: string | number;
    hint?: string;
    icon?: ReactNode;
    trend?: { label: string; positive?: boolean };
    href?: string;
    className?: string;
}

export const StatCard = (props: StatCardProps) => <StatTile {...props} />;

/** A row of figures above a list. */
export const StatStrip = ({ children, minCell = 190, className }: { children: ReactNode; minCell?: number; className?: string }) => (
    <StatGrid min={minCell} className={className}>{children}</StatGrid>
);
