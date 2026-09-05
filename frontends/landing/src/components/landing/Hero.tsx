"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Title, Text, Stack, Group, Badge } from "@mantine/core";
import { motion, useTransform } from "motion/react";
import { IconArrowRight, IconChevronDown, IconCircleCheck, IconShieldCheck, IconSchool } from "@tabler/icons-react";
import { Mascot, type MascotState } from "@/components/Mascot";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";
import { WavyUnderline } from "./WavyUnderline";
import { HeroFloatingIcons } from "./HeroFloatingIcons";
import { useLandingModals } from "./LandingModalContext";
import { useMotionPrefs, useSectionScrollProgress, staggerContainer, staggerItem } from "@/hooks/useScrollReveal";

const TRUST_BADGES = [
  { icon: IconCircleCheck, label: "Free Demo Class" },
  { icon: IconShieldCheck, label: "No Card Required" },
  { icon: IconSchool, label: "All Boards Covered" },
];

export default function Hero() {
  const { openBookDemo, openTeachWithUs, celebrateSignal } = useLandingModals();
  const { reduced } = useMotionPrefs();
  const sectionRef = useRef<HTMLElement>(null);

  const [mascotState, setMascotState] = useState<MascotState>("idle");

  // celebrateSignal increments once per successful Book-a-Demo/Teach-With-Us
  // submission (see LandingModalContext) — a real completion event, unlike
  // prelaunch's waitlist-submit. Runs the mascot's celebrate state for a
  // beat, then returns to idle.
  useEffect(() => {
    if (celebrateSignal === 0) return;
    setMascotState("celebrating");
    const t = setTimeout(() => setMascotState("idle"), 4500);
    return () => clearTimeout(t);
  }, [celebrateSignal]);

  // Tier B — background/decorative layers only, each at a different rate for
  // parallax depth, all derived from one shared scroll-progress read (see
  // useScrollReveal.ts) rather than a separate useScroll per layer.
  const { progress, neutral } = useSectionScrollProgress(sectionRef, ["start start", "end start"]);
  const meshY = useTransform(progress, [0, 1], neutral ? [0, 0] : [0, -80]);
  const figurineY = useTransform(progress, [0, 1], neutral ? [0, 0] : [0, -40]);
  const backdropY = useTransform(progress, [0, 1], neutral ? [0, 0] : [0, -20]);
  const cueOpacity = useTransform(progress, [0, 0.15], neutral ? [1, 1] : [1, 0]);

  return (
    <section
      ref={sectionRef}
      className="relative flex items-center min-h-[calc(100vh-4rem)] bg-slate-50 dark:bg-slate-950 transition-colors duration-500 overflow-hidden"
    >
      <motion.div style={{ y: meshY }}>
        <GradientMesh variant="hero" />
      </motion.div>
      <HeroFloatingIcons />
      {/* Stitch's line-art illustration, repurposed as a soft zoomed/blurred
          backdrop behind the mascot rather than a standalone graphic — keeps
          the mascot as the focal point while still using the artwork.
          Parallax is applied to this wrapper, not the background-image div's
          own properties, so the blur/position trick underneath is untouched. */}
      <motion.div
        aria-hidden
        className="absolute inset-0 -z-[1] opacity-[0.15] dark:opacity-[0.12] pointer-events-none"
        style={{
          y: backdropY,
          backgroundImage: "url(/illustrations/hero-line-art.jpg)",
          backgroundSize: "180%",
          backgroundPosition: "70% 40%",
          backgroundRepeat: "no-repeat",
          filter: "blur(18px)",
        }}
      />
      <motion.div
        className="relative z-10 w-full md:w-1/2 flex items-center justify-center p-6 md:p-12"
        variants={staggerContainer}
        initial="initial"
        animate="animate"
      >
        <Stack gap="lg" maw={560}>
          <motion.div variants={reduced ? undefined : staggerItem} className="w-fit">
            <Badge color="ocean" variant="light" size="lg" radius="sm" w="fit-content">
              Live 1:1 &amp; small-group tutoring
            </Badge>
          </motion.div>
          <motion.div variants={reduced ? undefined : staggerItem}>
            <Title
              order={1}
              fz={{ base: 32, md: 44 }}
              lh={1.15}
              fw={800}
              style={{ fontFamily: "var(--font-manrope)" }}
            >
              Personalized{" "}
              <span className="relative inline-block">
                tutoring
                <WavyUnderline width={140} />
              </span>{" "}
              that fits your child&apos;s pace
            </Title>
          </motion.div>
          <motion.div variants={reduced ? undefined : staggerItem}>
            <Text size="lg" c="dimmed">
              Book a free live demo class with a real teacher - pick your subjects, board,
              and preferred batch size, and we&apos;ll match you with the right tutor.
            </Text>
          </motion.div>
          <motion.div variants={reduced ? undefined : staggerItem}>
            <Group gap="md" mt="sm">
              <Button
                size="lg"
                radius="md"
                color="ocean"
                rightSection={<IconArrowRight size={18} />}
                onClick={openBookDemo}
                onMouseEnter={() => mascotState !== "celebrating" && setMascotState("pointing")}
                onMouseLeave={() => mascotState !== "celebrating" && setMascotState("idle")}
              >
                Book a Demo
              </Button>
              <Button size="lg" radius="md" variant="outline" color="ocean" onClick={openTeachWithUs}>
                Teach With Us
              </Button>
            </Group>
          </motion.div>
          <motion.div variants={reduced ? undefined : staggerItem}>
            <Group gap="lg" mt={4}>
              {TRUST_BADGES.map((b) => (
                <Group key={b.label} gap={6} wrap="nowrap">
                  <b.icon size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <Text size="xs" fw={600} c="dimmed">
                    {b.label}
                  </Text>
                </Group>
              ))}
            </Group>
          </motion.div>
        </Stack>
      </motion.div>

      <div className="hidden md:flex w-1/2 relative items-center justify-center pointer-events-auto select-none border-l border-slate-200/50 dark:border-slate-800/50">
        <motion.div style={{ y: figurineY }}>
          <Mascot state={mascotState} className="w-full" />
        </motion.div>
      </div>

      {!reduced && (
        <motion.div
          aria-hidden
          className="hidden md:flex absolute bottom-6 left-1/2 -translate-x-1/2 flex-col items-center gap-1 text-slate-400 dark:text-slate-600"
          style={{ opacity: cueOpacity }}
        >
          <Text size="xs" fw={500}>
            Scroll
          </Text>
          <IconChevronDown size={18} />
        </motion.div>
      )}
    </section>
  );
}
