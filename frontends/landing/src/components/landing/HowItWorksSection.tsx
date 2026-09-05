"use client";

import { useRef } from "react";
import { Container, SimpleGrid, Title, Text, Stack, ThemeIcon } from "@mantine/core";
import { motion } from "motion/react";
import { IconClipboardList, IconCalendarEvent, IconSchool } from "@tabler/icons-react";
import { useSectionParallax } from "@/hooks/useScrollReveal";

const STEPS = [
  {
    icon: IconClipboardList,
    title: "1. Book a demo",
    description: "Tell us your grade, board, subjects, and preferred batch size - takes two minutes.",
  },
  {
    icon: IconCalendarEvent,
    title: "2. We match a teacher",
    description: "Our team pairs you with a qualified teacher and schedules your free demo class.",
  },
  {
    icon: IconSchool,
    title: "3. Start learning",
    description: "Like the demo? Continue with regular classes, recordings, and progress tracking.",
  },
];

export default function HowItWorksSection() {
  const sectionRef = useRef<HTMLDivElement>(null);
  // The line "draws" itself (scaleX from a left origin) as this section is
  // scrolled through — the clearest scroll-storytelling moment on the page,
  // tying directly to the numbered steps below it.
  const lineScale = useSectionParallax(sectionRef, [0, 1], ["start end", "end start"]);

  return (
    <section className="py-20 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
      <Container size="lg">
        <Title order={2} fz={{ base: 26, md: 32 }} ta="center" mb={48}>
          How it works
        </Title>

        <div className="relative" ref={sectionRef}>
          {/* Connecting flow line — desktop only, sits behind the icons */}
          <div
            className="hidden sm:block absolute top-[28px] left-[16.5%] right-[16.5%] h-px bg-slate-200 dark:bg-slate-800"
            aria-hidden
          />
          <motion.div
            aria-hidden
            className="hidden sm:block absolute top-[28px] left-[16.5%] right-[16.5%] h-px origin-left"
            style={{ scaleX: lineScale, backgroundColor: "var(--mantine-color-ocean-6)" }}
          />
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xl">
            {STEPS.map((s, i) => (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.5, delay: i * 0.15, ease: "easeOut" }}
              >
                <Stack align="center" ta="center" gap="sm">
                  <div style={{ position: "relative" }}>
                    <ThemeIcon
                      size={56}
                      radius="xl"
                      color="ocean"
                      variant="light"
                      style={{ position: "relative", zIndex: 1, border: "3px solid var(--mantine-color-body)" }}
                    >
                      <s.icon size={28} />
                    </ThemeIcon>
                    <div
                      style={{
                        position: "absolute",
                        top: -4,
                        right: -4,
                        zIndex: 2,
                        width: 22,
                        height: 22,
                        borderRadius: 9999,
                        backgroundColor: "var(--mantine-color-ocean-6)",
                        color: "white",
                        fontSize: 11,
                        fontWeight: 800,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        border: "2px solid var(--mantine-color-body)",
                      }}
                    >
                      {i + 1}
                    </div>
                  </div>
                  <Text fw={600} size="lg">{s.title}</Text>
                  <Text size="sm" c="dimmed" maw={280}>{s.description}</Text>
                </Stack>
              </motion.div>
            ))}
          </SimpleGrid>
        </div>
      </Container>
    </section>
  );
}
