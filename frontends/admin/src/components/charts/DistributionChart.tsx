"use client";

import {
    DonutChart as MantineDonutChart,
    type DonutChartProps,
} from "@mantine/charts";
import { motion } from "motion/react";

export interface DistributionChartProps extends DonutChartProps {}

/**
 * Distribution / completion ratio chart — wraps Mantine DonutChart
 * with entrance animation (400ms easeOut).
 */
export function DistributionChart({ ...props }: DistributionChartProps) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            style={{ display: "flex", justifyContent: "center" }}
        >
            <MantineDonutChart
                styles={{ root: { fontFamily: "Poppins, sans-serif" } }}
                {...props}
            />
        </motion.div>
    );
}
