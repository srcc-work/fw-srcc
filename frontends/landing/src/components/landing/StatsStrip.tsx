"use client";

import { Container, SimpleGrid, Text, Group } from "@mantine/core";
import { motion } from "motion/react";
import { IconUsersGroup, IconVideo, IconGift, IconSchool } from "@tabler/icons-react";

const STATS = [
  { icon: IconUsersGroup, value: "1:1, Duo & Squad", label: "Batch sizes to fit any budget" },
  { icon: IconVideo, value: "100%", label: "Classes recorded & replayable" },
  { icon: IconGift, value: "Free", label: "First demo class, no card required" },
  { icon: IconSchool, value: "All boards", label: "CBSE, ICSE & state boards covered" },
];

export default function StatsStrip() {
  return (
    <section className="py-12 bg-white dark:bg-slate-900 transition-colors duration-500">
      <Container size="lg">
        <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="md">
          {STATS.map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.4, delay: i * 0.06, ease: "easeOut" }}
              className="rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4"
            >
              <Group gap="sm" wrap="wrap" align="flex-start">
                <motion.div
                  className="shrink-0 w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-900/40 flex items-center justify-center"
                  initial={{ scale: 0.4, opacity: 0 }}
                  whileInView={{ scale: 1, opacity: 1 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ type: "spring", bounce: 0.4, delay: i * 0.06 }}
                >
                  <s.icon size={20} className="text-sky-700 dark:text-sky-400" />
                </motion.div>
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ duration: 0.35, delay: i * 0.06 + 0.08, ease: "easeOut" }}
                >
                  <Text fw={700} fz={{ base: 16, md: 18 }} c="ocean.7" className="dark:text-sky-400">
                    {s.value}
                  </Text>
                  <Text size="xs" c="dimmed" maw={160}>
                    {s.label}
                  </Text>
                </motion.div>
              </Group>
            </motion.div>
          ))}
        </SimpleGrid>
      </Container>
    </section>
  );
}
