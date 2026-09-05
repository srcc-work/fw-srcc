"use client";

import {
    AreaChart as MantineAreaChart,
    type AreaChartProps,
} from "@mantine/charts";
import { motion } from "motion/react";
import { colors } from "@/theme/tokens";

export interface TrendChartProps extends Omit<AreaChartProps, "data"> {
    data: Record<string, unknown>[];
}

/**
 * Trend over time — wraps Mantine AreaChart with Ocean Depth theme colors
 * and staggered entrance animation (400ms easeOut).
 */
export function TrendChart({ data, ...props }: TrendChartProps) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
        >
            <MantineAreaChart
                data={data}
                curveType="monotone"
                fillOpacity={0.15}
                gridAxis="xy"
                styles={{
                    root: { fontFamily: "Poppins, sans-serif" },
                }}
                {...props}
            />
        </motion.div>
    );
}
