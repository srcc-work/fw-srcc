"use client";

import { Container, Title, Text, Stack, ThemeIcon } from "@mantine/core";
import { motion } from "motion/react";
import {
  IconMath,
  IconFlask,
  IconCode,
  IconBook2,
  IconLanguage,
  IconAtom2,
  IconMicroscope,
  IconWorld,
  IconDots,
} from "@tabler/icons-react";
import { Card } from "@/components/ui/Card";
import { useOptionNames } from "@/hooks/useOptionNames";
import { useLandingModals } from "./LandingModalContext";
import styles from "./SubjectsCarousel.module.css";

// Subjects come from the same admin-curated /options/subject table every
// booking modal reads from (see useOptionNames) — this row is real data,
// not a hardcoded list, so a new subject added in admin shows up here
// automatically. A generic "Other" catch-all entry (if present in that
// table) is filtered out — it doesn't read well in a subjects showcase.
const SUBJECT_ICONS: Record<string, typeof IconMath> = {
  Maths: IconMath,
  Science: IconFlask,
  Physics: IconAtom2,
  Chemistry: IconFlask,
  Biology: IconMicroscope,
  "Computer Science": IconCode,
  English: IconBook2,
  Hindi: IconLanguage,
  "Social Studies": IconWorld,
};

function iconFor(name: string) {
  return SUBJECT_ICONS[name] || IconDots;
}

export default function SubjectsCarousel() {
  const { names: rawNames, isLoading } = useOptionNames("subject");
  const { openBookDemo } = useLandingModals();

  const names = rawNames.filter((n) => n.trim().toLowerCase() !== "other");

  if (!isLoading && names.length === 0) return null;

  const displayNames = isLoading ? (Array.from({ length: 6 }) as (string | undefined)[]) : names;
  // Duplicate the row once so the marquee can loop seamlessly at -50%.
  const trackItems = [...displayNames, ...displayNames];

  return (
    <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500">
      <Container size="lg" px={0}>
        <Stack gap="xs" align="center" mb={40} px="md">
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center">
            Subjects we teach
          </Title>
          <Text c="dimmed" ta="center" maw={560}>
            One platform, every subject your child needs - pick one or bundle a few into a
            combo batch.
          </Text>
        </Stack>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          style={{ overflow: "hidden" }}
        >
          <div className={styles.track}>
            {trackItems.map((name, i) => {
              const Icon = name ? iconFor(name as string) : IconDots;
              return (
                <div
                  key={`${name ?? "loading"}-${i}`}
                  onClick={openBookDemo}
                  style={{ cursor: "pointer", flex: "0 0 auto", width: 220, padding: "0 10px" }}
                >
                  <Card style={{ height: 176 }}>
                    <Stack align="center" justify="center" gap="sm" h="100%">
                      <ThemeIcon size={56} radius="xl" color="ocean" variant="light">
                        <Icon size={30} />
                      </ThemeIcon>
                      <Text fw={600} size="md" ta="center">
                        {name ? (name as string) : " "}
                      </Text>
                    </Stack>
                  </Card>
                </div>
              );
            })}
          </div>
        </motion.div>
      </Container>
    </section>
  );
}
