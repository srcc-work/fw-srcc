"use client";

import { Modal, Stepper, Group, Button, Text, Box, useMantineColorScheme } from "@mantine/core";
import { motion, AnimatePresence } from "motion/react";
import { IconArrowLeft, IconArrowRight, IconCheck, IconSparkles } from "@tabler/icons-react";
import { colors, radii } from "@/theme/tokens";
import { useMotionPrefs } from "@/hooks/useScrollReveal";

export interface FormStepDef {
    label: string;
    description: string;
    icon: React.ReactNode;
    content: React.ReactNode;
}

interface MultiStepFormModalProps {
    opened: boolean;
    onClose: () => void;
    title: string;
    steps: FormStepDef[];
    activeStep: number;
    onNext: () => void;
    onBack: () => void;
    onSubmit: () => void;
    submitting: boolean;
    submitLabel: string;
}

/**
 * Shared wizard chrome for landing's two lead-capture forms (BookDemoModal,
 * TeachWithUsModal) — replaces the previous single-scroll flat forms with a
 * guided multi-step flow. A left rail (gradient-backed) shows progress via
 * Stepper; the right pane swaps step content with a light fade/slide.
 */
export function MultiStepFormModal({
    opened,
    onClose,
    title,
    steps,
    activeStep,
    onNext,
    onBack,
    onSubmit,
    submitting,
    submitLabel,
}: MultiStepFormModalProps) {
    const isLastStep = activeStep === steps.length - 1;
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;
    const { reduced } = useMotionPrefs();

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <div>
                    <Text size="xl" fw={800} style={{ color: tColors.textPrimary }} className="flex items-center gap-2">
                        <IconSparkles size={20} style={{ color: tColors.primary }} />
                        {title}
                    </Text>
                    <Text size="sm" c="dimmed">
                        {steps[activeStep]?.description}
                    </Text>
                </div>
            }
            size="lg"
            radius={24}
            centered
            overlayProps={{ backgroundOpacity: 0.45, blur: 6 }}
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    maxHeight: "calc(100vh - 60px)",
                    backgroundColor: isDark ? "rgba(15, 23, 42, 0.88)" : "rgba(255, 255, 255, 0.85)",
                    backdropFilter: "blur(20px)",
                    WebkitBackdropFilter: "blur(20px)",
                    borderColor: isDark ? "rgba(51, 65, 85, 0.6)" : "rgba(255, 255, 255, 0.7)",
                    borderWidth: 1,
                    borderStyle: "solid",
                    boxShadow: isDark
                        ? "0 25px 60px -15px rgba(0, 0, 0, 0.5)"
                        : `0 25px 60px -15px ${tColors.primary}33`,
                },
                header: {
                    backgroundColor: "transparent",
                    borderBottom: `1px solid ${tColors.border}`,
                },
                body: {
                    padding: 0,
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                },
            }}
        >
            {/* Horizontal numbered step-progress bar across the top, matching the
                mockup's wizard chrome — connecting lines + circles, checkmark once
                a step is passed. Hidden on phone screens — too cramped at that
                width; the step description text in the modal title is enough
                context there. */}
            <Box px="xl" pt="lg" pb="xs" visibleFrom="sm" style={{ borderBottom: `1px solid ${tColors.border}` }}>
                <Stepper active={activeStep} size="sm" color="ocean" iconSize={28}>
                    {steps.map((step, i) => (
                        <Stepper.Step
                            key={step.label}
                            label={step.label}
                            icon={
                                i === activeStep && !reduced ? (
                                    <motion.span
                                        key={activeStep}
                                        initial={{ scale: 0.5 }}
                                        animate={{ scale: 1 }}
                                        transition={{ type: "spring", bounce: 0.5, duration: 0.4 }}
                                    >
                                        {i + 1}
                                    </motion.span>
                                ) : (
                                    i + 1
                                )
                            }
                        />
                    ))}
                </Stepper>
            </Box>

            <div
                style={{
                    flex: 1,
                    minWidth: 0,
                    overflowY: "auto",
                    padding: "24px 32px",
                }}
            >
                <AnimatePresence mode="wait">
                    {reduced ? (
                        <motion.div
                            key={activeStep}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.12 }}
                        >
                            {steps[activeStep]?.content}
                        </motion.div>
                    ) : (
                        <motion.div
                            key={activeStep}
                            initial={{ opacity: 0, x: 12, scale: 0.99 }}
                            animate={{ opacity: 1, x: 0, scale: 1 }}
                            exit={{ opacity: 0, x: -12, scale: 0.99 }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                        >
                            {steps[activeStep]?.content}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <Group
                justify="space-between"
                p="md"
                style={{
                    borderTop: `1px solid ${tColors.border}`,
                    backgroundColor: "transparent",
                    flexShrink: 0,
                }}
            >
                <Button
                    variant="subtle"
                    color="gray"
                    onClick={activeStep === 0 ? onClose : onBack}
                    disabled={submitting}
                    leftSection={activeStep > 0 ? <IconArrowLeft size={16} /> : undefined}
                >
                    {activeStep === 0 ? "Cancel" : "Back"}
                </Button>
                {isLastStep ? (
                    <Button
                        variant="gradient"
                        gradient={{ from: tColors.primary, to: tColors.secondary, deg: 90 }}
                        loading={submitting}
                        onClick={onSubmit}
                        rightSection={<IconCheck size={16} />}
                        style={{ boxShadow: `0 8px 20px -6px ${tColors.primary}66` }}
                    >
                        {submitLabel}
                    </Button>
                ) : (
                    <Button
                        variant="gradient"
                        gradient={{ from: tColors.primary, to: tColors.secondary, deg: 90 }}
                        onClick={onNext}
                        rightSection={<IconArrowRight size={16} />}
                        style={{ boxShadow: `0 8px 20px -6px ${tColors.primary}66` }}
                    >
                        Next
                    </Button>
                )}
            </Group>
        </Modal>
    );
}
