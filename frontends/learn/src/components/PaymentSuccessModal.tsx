"use client";

import { Modal, Button, Text, Title } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";

const CONFETTI_COLORS = ["#0EA5E9", "#14B8A6", "#F59E0B", "#EC4899", "#8B5CF6", "#22C55E"];

function ConfettiBurst() {
    // 18 dots flung outward at random angles/distances via CSS custom
    // properties, pure motion/CSS — no external confetti library needed for
    // one small celebratory burst.
    const pieces = Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2 + Math.random() * 0.4;
        const distance = 90 + Math.random() * 60;
        return {
            id: i,
            x: Math.cos(angle) * distance,
            y: Math.sin(angle) * distance - 20,
            color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            size: 6 + Math.random() * 5,
            delay: Math.random() * 0.1,
        };
    });
    return (
        <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "visible" }}>
            {pieces.map((p) => (
                <motion.span
                    key={p.id}
                    initial={{ opacity: 1, x: 0, y: 0, scale: 0, rotate: 0 }}
                    animate={{ opacity: 0, x: p.x, y: p.y, scale: 1, rotate: 180 }}
                    transition={{ duration: 0.9, delay: p.delay, ease: "easeOut" }}
                    style={{
                        position: "absolute",
                        top: "50%",
                        left: "50%",
                        width: p.size,
                        height: p.size,
                        borderRadius: p.id % 2 === 0 ? "50%" : "2px",
                        background: p.color,
                    }}
                />
            ))}
        </div>
    );
}

export function PaymentSuccessModal({
    opened,
    onClose,
    message,
}: {
    opened: boolean;
    onClose: () => void;
    message?: string;
}) {
    return (
        <Modal
            opened={opened}
            onClose={onClose}
            centered
            radius="lg"
            withCloseButton={false}
            overlayProps={{ backgroundOpacity: 0.6, blur: 3 }}
            padding="xl"
        >
            <div className="flex flex-col items-center text-center py-2">
                <div className="relative flex items-center justify-center mb-5" style={{ width: 88, height: 88 }}>
                    <AnimatePresence>{opened && <ConfettiBurst />}</AnimatePresence>
                    <motion.div
                        initial={{ scale: 0, rotate: -30 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: "spring", stiffness: 260, damping: 15, delay: 0.05 }}
                        className="w-full h-full rounded-full flex items-center justify-center"
                        style={{ background: "linear-gradient(135deg, #14B8A6, #0EA5E9)" }}
                    >
                        <IconCheck size={44} color="white" stroke={3} />
                    </motion.div>
                </div>

                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                >
                    <Title order={2} className="text-[var(--text-primary)]">
                        Payment successful! 🎉
                    </Title>
                    <Text size="sm" c="dimmed" mt="xs" maw={340}>
                        {message || "Your classes will be assigned soon — you'll be notified as soon as a teacher and schedule are confirmed."}
                    </Text>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="w-full mt-6"
                >
                    <Button fullWidth color="teal" size="md" radius="md" onClick={onClose}>
                        Great, thanks!
                    </Button>
                </motion.div>
            </div>
        </Modal>
    );
}
