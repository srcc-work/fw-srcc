"use client";

import { Container, Title, Text, Stack, SimpleGrid, ThemeIcon, Button, Badge, Anchor, Group } from "@mantine/core";
import { motion } from "motion/react";
import { IconMail, IconCalendarEvent, IconChalkboard, IconClock } from "@tabler/icons-react";
import FAQSection from "@/components/landing/FAQSection";
import { Card } from "@/components/ui/Card";
import { useLandingModals } from "@/components/landing/LandingModalContext";
import { staggerContainer, staggerItem } from "@/hooks/useScrollReveal";

const FALLBACK_EMAIL = "hello@flextudy.com";
const FALLBACK_RESPONSE_TIME = "We typically respond within one business day.";

interface ContactContentProps {
  contactEmail: string | null;
  contactResponseTime: string | null;
}

// useLandingModals() reads context from LandingModalProvider, which
// LandingShell mounts as part of its own subtree — calling the hook here
// (a child of LandingShell) rather than in ContactPage itself (an ancestor
// of LandingShell) is required, not just tidier: calling it in ContactPage's
// body threw "must be used within LandingModalProvider" since that call
// site sits outside the provider in the component tree.
export default function ContactContent({ contactEmail, contactResponseTime }: ContactContentProps) {
  const { openBookDemo, openTeachWithUs } = useLandingModals();
  const email = contactEmail || FALLBACK_EMAIL;
  const responseTime = contactResponseTime || FALLBACK_RESPONSE_TIME;

  const CONTACT_OPTIONS = [
    {
      icon: IconCalendarEvent,
      title: "Book a free demo",
      description: "Fastest way to get started - a live class with a real teacher, no cost, no commitment.",
      action: { label: "Book a Demo", onClick: openBookDemo },
      primary: true,
    },
    {
      icon: IconChalkboard,
      title: "Interested in teaching?",
      description: "Tell us about your experience and subjects - we'll reach out about joining as a teacher.",
      action: { label: "Teach With Us", onClick: openTeachWithUs },
    },
    {
      icon: IconMail,
      title: "Email us directly",
      description: "Questions about pricing, boards covered, or anything else before booking.",
      action: { label: email, href: `mailto:${email}` },
    },
  ];

  return (
    <>
      <section className="pt-28 pb-16 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
        <Container size="sm">
          <motion.div variants={staggerContainer} initial="initial" animate="animate">
            <Stack gap="md" align="center" ta="center">
              <motion.div variants={staggerItem}>
                <Badge color="ocean" variant="light" size="lg" radius="sm">
                  Contact
                </Badge>
              </motion.div>
              <motion.div variants={staggerItem}>
                <Title
                  order={1}
                  fz={{ base: 30, md: 40 }}
                  fw={800}
                  style={{ fontFamily: "var(--font-manrope)" }}
                >
                  Have a question before booking?
                </Title>
              </motion.div>
              <motion.div variants={staggerItem}>
                <Text c="dimmed" size="lg" maw={560}>
                  Reach out however's easiest - or jump straight to a free demo class if you're
                  ready to try it out.
                </Text>
              </motion.div>
              <motion.div variants={staggerItem}>
                <Group gap={4} justify="center">
                  <IconClock size={14} />
                  <Text size="sm" c="dimmed">
                    {responseTime}
                  </Text>
                </Group>
              </motion.div>
            </Stack>
          </motion.div>
        </Container>
      </section>

      <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500">
        <Container size="lg">
          <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="lg">
            {CONTACT_OPTIONS.map((opt, i) => (
              <motion.div
                key={opt.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.5, delay: 0.1 + i * 0.09, ease: "easeOut" }}
                style={{ height: "100%" }}
              >
                <Card
                  style={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    ...(opt.primary && { backgroundColor: "var(--mantine-color-ocean-8)", borderColor: "var(--mantine-color-ocean-8)" }),
                  }}
                >
                  <ThemeIcon
                    size={44}
                    radius="md"
                    color={opt.primary ? undefined : "ocean"}
                    variant={opt.primary ? "white" : "light"}
                    mb="sm"
                  >
                    <opt.icon size={24} />
                  </ThemeIcon>
                  <Text fw={600} mb={4} c={opt.primary ? "white" : undefined}>
                    {opt.title}
                  </Text>
                  <Text size="sm" c={opt.primary ? "ocean.1" : "dimmed"} mb="md" style={{ flex: 1 }}>
                    {opt.description}
                  </Text>
                  {opt.action.href ? (
                    <Anchor href={opt.action.href} fw={600} size="sm" c={opt.primary ? "white" : undefined}>
                      {opt.action.label}
                    </Anchor>
                  ) : (
                    <Button
                      color={opt.primary ? "white" : "ocean"}
                      variant={opt.primary ? "white" : "filled"}
                      c={opt.primary ? "ocean.8" : undefined}
                      radius="md"
                      onClick={opt.action.onClick}
                      fullWidth
                    >
                      {opt.action.label}
                    </Button>
                  )}
                </Card>
              </motion.div>
            ))}
          </SimpleGrid>
        </Container>
      </section>

      <FAQSection />
    </>
  );
}
