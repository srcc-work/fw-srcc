"use client";

import { Container, Title, Text, Stack, Group, ThemeIcon, SimpleGrid, useMantineColorScheme } from "@mantine/core";
import { motion } from "motion/react";
import {
  IconCheck,
  IconX,
  IconSparkles,
  IconAlertCircle,
  IconShieldCheck,
  IconLock,
  IconHeadphones,
  IconClock,
} from "@tabler/icons-react";
import { Card } from "@/components/ui/Card";

const ROWS = [
  {
    feature: "Class Format",
    traditional: "Large lecture halls or pre-recorded videos",
    flextudy: "Live 1:1/duo/squad classes with an interactive whiteboard",
  },
  {
    feature: "Batch Size",
    traditional: "Groups of 20-100 students",
    flextudy: "Solo (1:1), Duo (1:2), or Squad (up to 4)",
  },
  {
    feature: "Doubt Solving",
    traditional: "Raise your hand and wait, or a delayed email reply",
    flextudy: "Ask freely in real time, in every class",
  },
  {
    feature: "Missed a Class?",
    traditional: "No recording, or a hard-to-find replay file",
    flextudy: "Every class and whiteboard is recorded automatically",
  },
  {
    feature: "Boards Covered",
    traditional: "One fixed curriculum template",
    flextudy: "CBSE, ICSE & major state boards, matched to your child",
  },
  {
    feature: "Commitment",
    traditional: "Yearly contracts, hard to exit",
    flextudy: "No lock-in - pay as you go, switch or pause anytime",
  },
];

const PILLARS = [
  { icon: IconShieldCheck, title: "Verified Teachers", desc: "Reviewed before joining the platform" },
  { icon: IconLock, title: "Safe & Secure", desc: "Every class is recorded, nothing off the record" },
  { icon: IconHeadphones, title: "Parent Support", desc: "A real response within one business day" },
  { icon: IconClock, title: "Flexible Schedule", desc: "Classes that fit your family's routine" },
];

function ComparisonRow({ feature, traditional, flextudy }: { feature: string; traditional: string; flextudy: string }) {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.5 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 py-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 items-start"
    >
      <Text fw={700} size="sm">
        {feature}
      </Text>
      <Group gap={8} wrap="wrap" align="flex-start">
        <IconX size={16} className="text-red-400 shrink-0 mt-0.5" />
        <Text size="sm" c="dimmed">
          {traditional}
        </Text>
      </Group>
      <Group
        gap={8}
        wrap="wrap"
        align="flex-start"
        p={10}
        style={{
          borderRadius: 10,
          // Numbered palette shades (ocean-0/1) are fixed regardless of color
          // scheme — a pale shade always renders pale, reading as a stray
          // light-mode card against a dark background. Swap to a translucent
          // tint of the same hue in dark mode instead of a solid pale fill.
          backgroundColor: isDark ? "rgba(56,189,248,0.12)" : "var(--mantine-color-ocean-0)",
          border: isDark ? "1px solid rgba(56,189,248,0.25)" : "1px solid var(--mantine-color-ocean-1)",
        }}
      >
        <IconCheck size={16} className="shrink-0 mt-0.5" style={{ color: "var(--mantine-color-ocean-6)" }} />
        <Text size="sm" fw={600}>
          {flextudy}
        </Text>
      </Group>
    </motion.div>
  );
}

export default function ComparisonSection() {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";
  return (
    <section className="py-20 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
      <Container size="lg">
        <Stack gap="xs" align="center" mb={40}>
          <Text size="xs" fw={800} tt="uppercase" c="ocean.6" style={{ letterSpacing: "0.05em" }}>
            How we stack up
          </Text>
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center" mt={4}>
            Traditional tuition vs. Flextudy
          </Title>
          <Text c="dimmed" ta="center" maw={560}>
            See why students learn faster and build more confidence with Flextudy.
          </Text>
        </Stack>

        <Card style={{ maxWidth: 900, margin: "0 auto" }}>
          <div className="hidden md:grid grid-cols-3 gap-4 pb-3 mb-1 border-b border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-400 uppercase tracking-wider">
            <span>Feature</span>
            <span>Traditional Tutoring</span>
            <span className="flex items-center gap-1" style={{ color: "var(--mantine-color-ocean-6)" }}>
              <IconSparkles size={13} /> Flextudy
            </span>
          </div>
          {ROWS.map((row) => (
            <ComparisonRow key={row.feature} {...row} />
          ))}

          <Group
            gap={12}
            mt="lg"
            p="md"
            wrap="wrap"
            align="flex-start"
            style={{
              borderRadius: 14,
              backgroundColor: isDark ? "rgba(6,182,212,0.12)" : "var(--mantine-color-cyan-0)",
              border: isDark ? "1px solid rgba(6,182,212,0.25)" : "1px solid var(--mantine-color-cyan-1)",
            }}
          >
            <IconAlertCircle size={22} className="shrink-0" style={{ color: "var(--mantine-color-cyan-7)" }} />
            <div>
              <Text size="sm" fw={700}>
                No card or payment required to book your demo.
              </Text>
              <Text size="xs" c="dimmed">
                Try a real class first - decide afterwards.
              </Text>
            </div>
          </Group>
        </Card>

        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="lg" mt={48} maw={900} mx="auto">
          {PILLARS.map((p, i) => (
            <motion.div
              key={p.title}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.4, delay: i * 0.07, ease: "easeOut" }}
              className="flex flex-col items-center text-center gap-2"
            >
              <ThemeIcon size={44} radius="xl" color="ocean" variant="light">
                <p.icon size={22} />
              </ThemeIcon>
              <Text size="sm" fw={700}>
                {p.title}
              </Text>
              <Text size="xs" c="dimmed">
                {p.desc}
              </Text>
            </motion.div>
          ))}
        </SimpleGrid>
      </Container>
    </section>
  );
}
