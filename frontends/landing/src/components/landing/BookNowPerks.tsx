"use client";

import { Container, SimpleGrid, Title, Text, Stack, ThemeIcon, useMantineColorScheme } from "@mantine/core";
import { motion } from "motion/react";
import {
  IconMedal,
  IconTag,
  IconUserCheck,
  IconClockHour4,
  IconRefresh,
} from "@tabler/icons-react";
import { useLandingModals } from "./LandingModalContext";

const PERKS = [
  {
    title: "Priority Scheduling",
    desc: "Book your free demo and get matched with a teacher's next available slot - no waiting list.",
    icon: IconMedal,
    accent: "ocean" as const,
  },
  {
    title: "Free First Class",
    desc: "Your demo class is completely free, with no card required and no obligation to continue.",
    icon: IconTag,
    accent: "cyan" as const,
  },
  {
    title: "Direct Teacher Match",
    desc: "We match your child to a qualified teacher based on grade, board, and subject - not a random assignment.",
    icon: IconUserCheck,
    accent: "teal" as const,
  },
  {
    title: "Fast Response Time",
    desc: "Questions before or after booking get a real reply from our team within one business day.",
    icon: IconClockHour4,
    accent: "ocean" as const,
  },
  {
    title: "Flexible Rescheduling",
    desc: "Life happens - reschedule a class or switch batch size any time after the demo, no penalty.",
    icon: IconRefresh,
    accent: "cyan" as const,
  },
];

export default function BookNowPerks() {
  const { openBookDemo } = useLandingModals();
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";

  return (
    <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500 relative overflow-hidden">
      {/* Numbered palette shades (cyan-2/ocean-2) don't invert with color
          scheme — a pale glow reads as a washed-out smudge on a dark
          background instead of an ambient glow, so dark mode uses the
          deeper end of the same palette instead. */}
      <div className="absolute top-[15%] right-[-8%] w-[380px] h-[380px] rounded-full blur-[90px] pointer-events-none" style={{ background: isDark ? "var(--mantine-color-cyan-8)" : "var(--mantine-color-cyan-2)", opacity: isDark ? 0.18 : 0.25 }} />
      <div className="absolute bottom-[10%] left-[-8%] w-[420px] h-[420px] rounded-full blur-[100px] pointer-events-none" style={{ background: isDark ? "var(--mantine-color-ocean-8)" : "var(--mantine-color-ocean-2)", opacity: isDark ? 0.18 : 0.25 }} />

      <Container size="lg" style={{ position: "relative", zIndex: 1 }}>
        <Stack gap="xs" align="center" mb={48}>
          <Text
            size="xs"
            fw={800}
            tt="uppercase"
            c="ocean.6"
            style={{ letterSpacing: "0.05em" }}
          >
            Why book with Flextudy
          </Text>
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center" mt={4}>
            Booking today gets you more
          </Title>
          <Text c="dimmed" ta="center" maw={560}>
            Beyond the class itself - here's what every family gets from the moment they book.
          </Text>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg" maw={960} mx="auto">
          {PERKS.map((perk, i) => (
            <motion.div
              key={perk.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{ duration: 0.45, delay: i * 0.08, ease: "easeOut" }}
              onClick={openBookDemo}
              className="cursor-pointer"
            >
              <div className="flex items-start gap-4 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-800/60 hover:shadow-md transition-all duration-300 h-full">
                <ThemeIcon size={44} radius="md" color={perk.accent} variant="light" style={{ flexShrink: 0 }}>
                  <perk.icon size={22} />
                </ThemeIcon>
                <div>
                  <Text fw={700} size="sm" mb={2}>
                    {perk.title}
                  </Text>
                  <Text size="xs" c="dimmed" style={{ lineHeight: 1.5 }}>
                    {perk.desc}
                  </Text>
                </div>
              </div>
            </motion.div>
          ))}
        </SimpleGrid>
      </Container>
    </section>
  );
}
