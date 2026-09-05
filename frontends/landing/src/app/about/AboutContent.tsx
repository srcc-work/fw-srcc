"use client";

import { Container, Title, Text, Stack, SimpleGrid, ThemeIcon, List, Badge, Divider, Button, Group, Progress, Avatar } from "@mantine/core";
import { motion } from "motion/react";
import {
  IconUsersGroup,
  IconVideo,
  IconReceipt2,
  IconShieldCheck,
  IconCircleCheck,
  IconArrowRight,
  IconChartLine,
} from "@tabler/icons-react";
import Image from "next/image";
import CTASection from "@/components/landing/CTASection";
import { Card } from "@/components/ui/Card";
import { AddressMap } from "@/components/landing/AddressMap";
import type { AboutValue, AboutCommitment, TeamMember, SiteSettings } from "@/lib/siteContent";

// Fixed allowlist — about_values.icon is a DB value, resolved to a real Tabler
// icon component here rather than ever being stored/executed as code.
const VALUE_ICON_MAP: Record<string, React.ComponentType<{ size?: number }>> = {
  IconUsersGroup,
  IconVideo,
  IconReceipt2,
  IconShieldCheck,
};

interface AboutContentProps {
  values: AboutValue[];
  commitments: AboutCommitment[];
  team: TeamMember[];
  settings: SiteSettings | null;
}

const FALLBACK_MISSION_BADGE = "Our Mission";
const FALLBACK_MISSION_TITLE = "We believe every student deserves a teacher who actually sees them";
const FALLBACK_MISSION_DESCRIPTION =
  "Flextudy connects students with qualified teachers for live, interactive tutoring - solo, duo, or small-group classes, with recordings and progress tracking built in from day one.";

export default function AboutContent({ values, commitments, team, settings }: AboutContentProps) {
  return (
    <>
      <section className="pt-28 pb-16 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
        <Container size="lg">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <motion.div
              initial={{ opacity: 0, x: -32 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, ease: "easeOut" }}
            >
              <Stack gap="md">
                <Badge color="ocean" variant="light" size="lg" radius="sm" w="fit-content">
                  {settings?.missionBadge || FALLBACK_MISSION_BADGE}
                </Badge>
                <Title
                  order={1}
                  fz={{ base: 30, md: 40 }}
                  fw={800}
                  style={{ fontFamily: "var(--font-manrope)" }}
                >
                  {settings?.missionTitle || FALLBACK_MISSION_TITLE}
                </Title>
                <Text c="dimmed" size="lg" maw={520}>
                  {settings?.missionDescription || FALLBACK_MISSION_DESCRIPTION}
                </Text>
                <Button
                  component="a"
                  href="#what-we-care-about"
                  size="md"
                  radius="md"
                  variant="outline"
                  color="ocean"
                  rightSection={<IconArrowRight size={16} />}
                  w="fit-content"
                >
                  Explore our methodology
                </Button>
              </Stack>
            </motion.div>
            <motion.div
              // Plain Tailwind dark: classes here (not a colorScheme-JS-
              // computed inline style) — the previous version picked its
              // background via useMantineColorScheme() inside this same
              // motion.div, which showed the wrong (light) colors on first
              // mount in dark mode until the page was unmounted and
              // remounted. Tailwind's dark: variant is driven directly by
              // the .dark class already on <html> before hydration even
              // starts, so it can't have that timing gap.
              className="hidden md:flex relative aspect-square items-center justify-center rounded-3xl overflow-hidden border border-sky-100 dark:border-slate-700 bg-gradient-to-br from-sky-50 to-cyan-50 dark:from-slate-800 dark:to-slate-900"
              initial={{ opacity: 0, x: 32 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, ease: "easeOut", delay: 0.1 }}
            >
              <Image
                src="/illustrations/mission-illustration.png"
                alt="Student writing in a notebook"
                fill
                sizes="(min-width: 768px) 400px, 0px"
                className="object-contain p-6"
                priority
              />
            </motion.div>
          </div>
        </Container>
      </section>

      {values.length > 0 && (
        <section id="what-we-care-about" className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500 scroll-mt-20">
          <Container size="lg">
            <Stack gap="xs" align="center" mb={40}>
              <Title order={2} fz={{ base: 24, md: 30 }} ta="center">
                What we care about
              </Title>
            </Stack>
            <SimpleGrid cols={{ base: 1, sm: 2, lg: 4 }} spacing="lg">
              {values.map((v, i) => {
                const Icon = VALUE_ICON_MAP[v.icon];
                return (
                  <motion.div
                    key={v.id}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.4 }}
                    transition={{ duration: 0.5, delay: i * 0.09, ease: "easeOut" }}
                    style={{ height: "100%" }}
                  >
                    <Card style={{ height: "100%" }}>
                      {Icon && (
                        <ThemeIcon size={44} radius="md" color="ocean" variant="light" mb="sm">
                          <Icon size={24} />
                        </ThemeIcon>
                      )}
                      <Text fw={600} mb={4}>
                        {v.title}
                      </Text>
                      <Text size="sm" c="dimmed">
                        {v.description}
                      </Text>
                    </Card>
                  </motion.div>
                );
              })}
            </SimpleGrid>
          </Container>
        </section>
      )}

      {team.length > 0 && (
        <section className="py-20 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
          <Container size="lg">
            <Stack gap="xs" align="center" mb={40}>
              <Title order={2} fz={{ base: 24, md: 30 }} ta="center">
                Meet the team
              </Title>
            </Stack>
            <div className="flex flex-wrap justify-center gap-6">
              {team.map((m, i) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.4 }}
                  transition={{ duration: 0.5, delay: i * 0.09, ease: "easeOut" }}
                  className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]"
                >
                  <Card style={{ height: "100%", textAlign: "center" }}>
                    <Stack align="center" gap="xs">
                      <div className="p-1 rounded-full overflow-hidden bg-sky-50 dark:bg-sky-900/25 border-2 border-sky-200 dark:border-sky-800">
                        <Avatar src={m.imageUrl || undefined} size={72} radius={72} color="ocean" style={{ overflow: "hidden" }}>
                          {!m.imageUrl && m.name.charAt(0)}
                        </Avatar>
                      </div>
                      <Text fw={600}>{m.name}</Text>
                      <Text size="xs" c="ocean">{m.role}</Text>
                      {m.bio && (
                        <Text size="xs" c="dimmed" fs="italic" ta="left" style={{ alignSelf: "stretch" }}>
                          {m.bio}
                        </Text>
                      )}
                    </Stack>
                  </Card>
                </motion.div>
              ))}
            </div>
          </Container>
        </section>
      )}

      <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500">
        <Container size="lg">
          <div className="grid md:grid-cols-2 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, x: -32 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
          >
            <Stack gap="md">
              <Title order={2} fz={{ base: 24, md: 30 }}>
                What every family gets
              </Title>
              <Divider />
              {commitments.length > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.5 }}
                  transition={{ duration: 0.4, ease: "easeOut" }}
                >
                  <List
                    spacing="sm"
                    size="md"
                    icon={
                      <ThemeIcon color="teal" size={22} radius="xl">
                        <IconCircleCheck size={14} />
                      </ThemeIcon>
                    }
                  >
                    {commitments.map((c) => (
                      <List.Item key={c.id}>{c.text}</List.Item>
                    ))}
                  </List>
                </motion.div>
              )}
            </Stack>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, x: 32 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.5, ease: "easeOut", delay: 0.1 }}
          >
            <Card>
              <Group gap="xs" mb="md">
                <ThemeIcon size={32} radius="md" color="teal" variant="light">
                  <IconChartLine size={18} />
                </ThemeIcon>
                <Text fw={600}>Progress you can actually see</Text>
              </Group>
              <Stack gap="sm">
                <div>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">Topic mastery this month</Text>
                    <Text size="xs" fw={700} c="teal">72%</Text>
                  </Group>
                  <Progress value={72} color="teal" size="sm" radius="xl" />
                </div>
                <div>
                  <Group justify="space-between" mb={4}>
                    <Text size="xs" c="dimmed">Classes attended</Text>
                    <Text size="xs" fw={700} c="ocean">11 / 12</Text>
                  </Group>
                  <Progress value={92} color="ocean" size="sm" radius="xl" />
                </div>
              </Stack>
              <Text size="xs" c="dimmed" mt="md">
                Every parent and student gets a live dashboard like this - not a
                vague progress report once a term.
              </Text>
            </Card>
          </motion.div>
          </div>
        </Container>
      </section>

      <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500">
        <Container size="sm">
          <Stack gap="xs" align="center" mb={32}>
            <Title order={2} fz={{ base: 24, md: 30 }} ta="center">
              Find us
            </Title>
          </Stack>
          <Card>
            <AddressMap address={settings?.officeAddress} lat={settings?.officeLat} lng={settings?.officeLng} />
          </Card>
        </Container>
      </section>

      <CTASection />
    </>
  );
}
