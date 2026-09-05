"use client";

import {
    BarChart as MantineBarChart,
    type BarChartProps,
} from "@mantine/charts";
import { motion } from "motion/react";

export interface CompareChartProps extends Omit<BarChartProps, "data"> {
    data: Record<string, unknown>[];
}

/**
 * Comparison chart — wraps Mantine BarChart with entrance animation (400ms).
 */
export function CompareChart({ data, ...props }: CompareChartProps) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
        >
            <MantineBarChart
                data={data}
                gridAxis="y"
                styles={{ root: { fontFamily: "Poppins, sans-serif" } }}
                {...props}
            />
        </motion.div>
    );
}
