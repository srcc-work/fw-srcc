"use client";

import { motion } from "motion/react";
import {
    IconBook2,
    IconBulb,
    IconSchool,
    IconDeviceLaptop,
    IconStar,
    IconTarget,
} from "@tabler/icons-react";
import { useMotionPrefs } from "@/hooks/useScrollReveal";

interface FloatingItemProps {
    children: React.ReactNode;
    top: string;
    left?: string;
    right?: string;
    delay: number;
    duration: number;
    initialRotate: number;
}

function FloatingItem({ children, top, left, right, delay, duration, initialRotate }: FloatingItemProps) {
    const { reduced } = useMotionPrefs();
    return (
        <motion.div
            className="absolute select-none pointer-events-none"
            style={{ top, left, right, color: "var(--mantine-color-ocean-6)" }}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={
                reduced
                    ? { opacity: 0.25 }
                    : {
                          y: [0, -14, 0],
                          rotate: [initialRotate, initialRotate + 4, initialRotate - 4, initialRotate],
                          opacity: [0.16, 0.24, 0.16],
                      }
            }
            transition={reduced ? { duration: 0.3 } : { duration, repeat: Infinity, ease: "easeInOut", delay }}
        >
            {children}
        </motion.div>
    );
}

/**
 * Refined, tuned-down version of a floating-icon ambient field: 6 icons
 * (not a dozen-plus swarm), slow drift, low opacity, existing tabler set —
 * a premium ambient touch behind the Hero mascot, not a busy particle
 * effect. Hidden on small screens where it would just read as clutter.
 */
export function HeroFloatingIcons() {
    return (
        <div className="hidden md:block absolute inset-0 -z-[1] pointer-events-none overflow-hidden" aria-hidden>
            <FloatingItem top="12%" left="6%" delay={0.2} duration={7} initialRotate={10}>
                <IconBook2 size={30} stroke={1.5} className="opacity-70" />
            </FloatingItem>
            <FloatingItem top="55%" left="10%" delay={1.2} duration={8} initialRotate={-8}>
                <IconBulb size={26} stroke={1.5} className="opacity-70" />
            </FloatingItem>
            <FloatingItem top="20%" right="8%" delay={0.6} duration={7.5} initialRotate={-12}>
                <IconSchool size={32} stroke={1.5} className="opacity-70" />
            </FloatingItem>
            <FloatingItem top="65%" right="12%" delay={1.6} duration={9} initialRotate={6}>
                <IconDeviceLaptop size={28} stroke={1.5} className="opacity-70" />
            </FloatingItem>
            <FloatingItem top="38%" left="18%" delay={0.9} duration={6.5} initialRotate={20}>
                <IconStar size={16} stroke={1.5} className="opacity-60" />
            </FloatingItem>
            <FloatingItem top="42%" right="22%" delay={2} duration={7} initialRotate={-16}>
                <IconTarget size={18} stroke={1.5} className="opacity-60" />
            </FloatingItem>
        </div>
    );
}
