import type { ReactNode } from "react";
import { StatGrid, StatTile } from "./StatTile";

export interface RibbonMetric {
    key: string;
    label: string;
    value: ReactNode;
    hint?: string;
    icon?: ReactNode;
    /** Longer explanation, shown on hover. */
    title?: string;
    onClick?: () => void;
    href?: string;
}

/** A row of figures above a list. */
export const MetricRibbon = ({ metrics }: { metrics: RibbonMetric[] }) => (
    <StatGrid>{metrics.map(({ key, ...metric }) => <StatTile key={key} {...metric} />)}</StatGrid>
);
