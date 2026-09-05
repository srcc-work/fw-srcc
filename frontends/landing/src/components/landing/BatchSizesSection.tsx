"use client";

import { Container, SimpleGrid, Title, Text, Stack, Group, Badge, ThemeIcon, useMantineColorScheme } from "@mantine/core";
import { motion } from "motion/react";
import {
  IconUser,
  IconUsers,
  IconUsersGroup,
  IconSchool,
  IconCrown,
  IconSparkles,
} from "@tabler/icons-react";
import { Card } from "@/components/ui/Card";

type AccentKey = "ocean" | "cyan" | "teal";

// Numbered palette shades (e.g. ocean-0/ocean-2) don't invert with color
// scheme — a pale highlight box reads as a stray light-mode patch on a dark
// card, so dark mode uses a translucent tint of the same hue instead.
const ACCENT_RGB: Record<AccentKey, string> = {
  ocean: "3,105,161",
  cyan: "6,182,212",
  teal: "13,148,136",
};

interface BatchPlan {
  size: string;
  title: string;
  subtitle: string;
  desc: string;
  studentCount: number;
  idealFor: string[];
  highlightText: string;
  accent: AccentKey;
  icon: typeof IconUser;
  isPopular?: boolean;
}

const PLANS: BatchPlan[] = [
  {
    size: "1:1",
    title: "Solo",
    subtitle: "Maximum personal attention",
    desc: "A dedicated teacher focused entirely on your child's pace, with fully flexible scheduling around their routine.",
    studentCount: 1,
    idealFor: [
      "Students who need individual attention",
      "Building confidence at their own pace",
      "A fully personalized syllabus focus",
    ],
    highlightText: "students who need complete individual attention.",
    accent: "ocean",
    icon: IconUser,
  },
  {
    size: "1:2",
    title: "Duo",
    subtitle: "Personal attention, plus a peer",
    desc: "Learn alongside one matched classmate (or a friend/sibling) while still getting highly personalized guidance from the teacher.",
    studentCount: 2,
    idealFor: [
      "Students who enjoy collaborative learning",
      "Healthy peer motivation",
      "A lower per-student price than Solo",
    ],
    highlightText: "students who benefit from learning with one study partner.",
    accent: "cyan",
    icon: IconUsers,
    isPopular: true,
  },
  {
    size: "1:4",
    title: "Squad",
    subtitle: "Learn together, grow together",
    desc: "A small-group classroom of up to four students, learning through discussion and teamwork while the teacher still tracks everyone individually.",
    studentCount: 4,
    idealFor: [
      "Students who enjoy teamwork",
      "Interactive, discussion-driven classes",
      "The most affordable batch size",
    ],
    highlightText: "students who thrive in engaging group environments.",
    accent: "teal",
    icon: IconUsersGroup,
  },
];

export default function BatchSizesSection() {
  const { colorScheme } = useMantineColorScheme();
  const isDark = colorScheme === "dark";
  return (
    <section className="py-20 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
      <Container size="lg">
        <Stack gap="xs" align="center" mb={48}>
          <Badge color="ocean" variant="light" size="lg" radius="sm" leftSection={<IconSparkles size={14} />}>
            Choose your batch size
          </Badge>
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center" mt="xs">
            Learning made personal
          </Title>
          <Text c="dimmed" ta="center" maw={560}>
            Pick the batch size that fits your child - and their budget. Switch anytime after the demo.
          </Text>
        </Stack>

        <SimpleGrid cols={{ base: 1, lg: 3 }} spacing="lg">
          {PLANS.map((plan, i) => (
            <motion.div
              key={plan.size}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.5, delay: i * 0.12, ease: "easeOut" }}
              style={{ height: "100%" }}
            >
              <Card
                interactive
                style={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  borderTop: `3px solid var(--mantine-color-${plan.accent}-6)`,
                }}
              >
                <Group justify="space-between" align="flex-start" mb="md">
                  <div>
                    <Badge color={plan.accent} size="sm" radius="sm" mb={8}>
                      {plan.size}
                    </Badge>
                    <Text fw={800} fz="xl">
                      {plan.title}
                    </Text>
                    <Text size="xs" fw={600} c={`${plan.accent}.6`}>
                      {plan.subtitle}
                    </Text>
                  </div>
                  <ThemeIcon size={48} radius="md" color={plan.accent} variant="light">
                    <plan.icon size={26} />
                  </ThemeIcon>
                </Group>

                <Text size="sm" c="dimmed" mb="md">
                  {plan.desc}
                </Text>

                <Group gap={8} mb="md">
                  <Badge variant="default" size="sm" leftSection={<IconSchool size={12} />}>
                    1 Teacher
                  </Badge>
                  <Badge variant="default" size="sm" leftSection={<IconUsers size={12} />}>
                    {plan.studentCount} {plan.studentCount === 1 ? "Student" : "Students"}
                  </Badge>
                </Group>

                <Stack gap={6} mb="md" style={{ flex: 1 }}>
                  {plan.idealFor.map((item) => (
                    <Group key={item} gap={8} wrap="nowrap" align="flex-start">
                      <span
                        style={{
                          marginTop: 7,
                          width: 5,
                          height: 5,
                          borderRadius: 9999,
                          backgroundColor: `var(--mantine-color-${plan.accent}-6)`,
                          flexShrink: 0,
                        }}
                      />
                      <Text size="sm" c="dimmed">
                        {item}
                      </Text>
                    </Group>
                  ))}
                </Stack>

                <Group
                  gap={10}
                  align="flex-start"
                  wrap="wrap"
                  p="sm"
                  style={{
                    borderRadius: 12,
                    backgroundColor: isDark ? `rgba(${ACCENT_RGB[plan.accent]},0.14)` : `var(--mantine-color-${plan.accent}-0)`,
                    border: isDark ? `1px solid rgba(${ACCENT_RGB[plan.accent]},0.3)` : `1px solid var(--mantine-color-${plan.accent}-2)`,
                  }}
                >
                  <ThemeIcon size={28} radius="md" color={plan.accent} variant="filled">
                    <IconCrown size={14} />
                  </ThemeIcon>
                  <div>
                    <Text size="xs" fw={800} tt="uppercase" c="dimmed">
                      Best for
                    </Text>
                    <Text size="xs" fw={600}>
                      {plan.highlightText}
                    </Text>
                  </div>
                </Group>
              </Card>
            </motion.div>
          ))}
        </SimpleGrid>
      </Container>
    </section>
  );
}
