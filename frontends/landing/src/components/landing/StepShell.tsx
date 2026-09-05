"use client";

import React from "react";
import { Stack } from "@mantine/core";
import { motion } from "motion/react";
import { useMotionPrefs, staggerContainer, staggerItem } from "@/hooks/useScrollReveal";

/**
 * Drop-in replacement for the `<Stack gap="md">` every BookDemoModal/
 * TeachWithUsModal step component wraps its fields in — staggers each direct
 * child in on mount. Not scroll-triggered: modal content isn't in a scroll
 * context, so this fires once when the step becomes active (MultiStepFormModal
 * already remounts step content via its `key={activeStep}` AnimatePresence).
 */
export function StepShell({ children }: { children: React.ReactNode }) {
    const { reduced } = useMotionPrefs();
    const items = React.Children.toArray(children);

    return (
        <motion.div variants={staggerContainer} initial="initial" animate="animate">
            <Stack gap="md">
                {items.map((child, i) => (
                    <motion.div
                        key={i}
                        variants={reduced ? undefined : staggerItem}
                        initial={reduced ? { opacity: 0 } : undefined}
                        animate={reduced ? { opacity: 1 } : undefined}
                        transition={reduced ? { duration: 0.15 } : undefined}
                    >
                        {child}
                    </motion.div>
                ))}
            </Stack>
        </motion.div>
    );
}
