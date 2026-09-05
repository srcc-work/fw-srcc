"use client";

import { useRef } from "react";
import { Container, Title, Text, Button, Stack, Paper } from "@mantine/core";
import { motion } from "motion/react";
import { IconArrowRight } from "@tabler/icons-react";
import { useLandingModals } from "./LandingModalContext";
import { useSectionParallax } from "@/hooks/useScrollReveal";

export default function CTASection() {
  const { openBookDemo } = useLandingModals();
  const sectionRef = useRef<HTMLDivElement>(null);
  // Background glow "resolves"/brightens as this final section is scrolled
  // into view — content itself keeps the plain whileInView fade below.
  const glowOpacity = useSectionParallax(sectionRef, [0.3, 1], ["start end", "start start"]);
  const glowScale = useSectionParallax(sectionRef, [0.97, 1], ["start end", "start start"]);

  return (
    <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500" ref={sectionRef}>
      <Container size="md">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <motion.div style={{ scale: glowScale }}>
            <Paper
              radius="xl"
              p={{ base: "xl", md: 48 }}
              bg="ocean.5"
              c="white"
              style={{
                position: "relative",
                overflow: "hidden",
              }}
            >
              <motion.div
                aria-hidden
                className="absolute inset-0"
                style={{
                  opacity: glowOpacity,
                  backgroundImage:
                    "radial-gradient(circle at 85% 15%, rgba(255,255,255,0.16) 0%, transparent 55%)",
                }}
              />
              <Stack align="center" ta="center" gap="md" style={{ position: "relative", zIndex: 1 }}>
                <Title order={2} fz={{ base: 24, md: 30 }} c="white">
                  Ready to see Flextudy in action?
                </Title>
                <Text c="white" opacity={0.9} maw={480}>
                  Book a free demo class today - no commitment, just a real class with a real teacher.
                </Text>
                <Button
                  size="lg"
                  radius="md"
                  color="white"
                  variant="white"
                  c="ocean.7"
                  rightSection={<IconArrowRight size={18} />}
                  onClick={openBookDemo}
                >
                  Book a Demo
                </Button>
              </Stack>
            </Paper>
          </motion.div>
        </motion.div>
      </Container>
    </section>
  );
}
