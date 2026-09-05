"use client";

import { Container, SimpleGrid, Title, Text, ThemeIcon, Stack } from "@mantine/core";
import { motion } from "motion/react";
import { useMediaQuery } from "@mantine/hooks";
import {
  IconChalkboard,
  IconUsersGroup,
  IconDeviceLaptop,
  IconChartBar,
  IconDeviceDesktopAnalytics,
  IconHome2,
} from "@tabler/icons-react";
import { Card } from "@/components/ui/Card";
import { FeatureShowcase, type ShowcaseFeature } from "./FeatureShowcase";

const FEATURES: ShowcaseFeature[] = [
  {
    icon: IconChalkboard,
    title: "Live interactive classes",
    desc: "Real-time video classes with an integrated whiteboard, not pre-recorded videos - a real teacher watching a real student, in the moment a concept clicks.",
    accent: "ocean",
    gradient: "from-blue-500 to-indigo-500",
    shadowClass: "shadow-blue-500/20",
  },
  {
    icon: IconUsersGroup,
    title: "Solo, duo, or squad batches",
    desc: "Choose a 1:1 session, a duo with a friend, or a small-group squad batch.",
    accent: "cyan",
    gradient: "from-purple-500 to-fuchsia-500",
    shadowClass: "shadow-purple-500/20",
  },
  {
    icon: IconDeviceLaptop,
    title: "Recordings for every class",
    desc: "Missed a class? Every session and whiteboard is recorded and available to replay.",
    accent: "ocean",
    gradient: "from-amber-500 to-yellow-500",
    shadowClass: "shadow-amber-500/20",
  },
  {
    icon: IconChartBar,
    title: "Progress you can track",
    desc: "Exams, submissions, and teacher feedback are all in one dashboard.",
    accent: "cyan",
    gradient: "from-green-500 to-emerald-500",
    shadowClass: "shadow-green-500/20",
  },
  {
    icon: IconDeviceDesktopAnalytics,
    title: "Interactive learning",
    desc: "Digital whiteboards, quizzes, and continuous assessments help students actually understand a concept, not just hear it.",
    accent: "teal",
    gradient: "from-sky-500 to-cyan-500",
    shadowClass: "shadow-sky-500/20",
  },
  {
    icon: IconHome2,
    title: "Learn from home",
    desc: "No commuting, no lost travel time - join every class from wherever your child is comfortable.",
    accent: "ocean",
    gradient: "from-rose-500 to-pink-500",
    shadowClass: "shadow-rose-500/20",
  },
];

export default function FeaturesSection() {
  // Matches the demo's own mobile/desktop split (width < 768px) exactly, so
  // the book never renders too cramped to be usable.
  const isMobile = useMediaQuery("(max-width: 48em)");

  return (
    <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500">
      <Container size="lg">
        <Stack gap="xs" align="center" mb={48}>
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center">
            Why families choose Flextudy
          </Title>
          <Text c="dimmed" ta="center" maw={560}>
            Everything you need for effective online tutoring, built into one platform.
          </Text>
        </Stack>

        {isMobile ? (
          <SimpleGrid cols={2} spacing="md">
            {FEATURES.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.5, delay: i * 0.06, ease: "easeOut" }}
                style={{ height: "100%" }}
              >
                <Card style={{ height: "100%" }}>
                  <ThemeIcon size={40} radius="md" color={f.accent} variant="light" mb="sm">
                    <f.icon size={22} />
                  </ThemeIcon>
                  <Text fw={600} size="sm" mb={4}>
                    {f.title}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {f.desc}
                  </Text>
                </Card>
              </motion.div>
            ))}
          </SimpleGrid>
        ) : (
          <FeatureShowcase features={FEATURES} />
        )}
      </Container>
    </section>
  );
}
