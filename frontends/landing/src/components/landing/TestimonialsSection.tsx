"use client";

import { useRef, useState } from "react";
import { Container, Title, Text, Stack, Group, Avatar, Rating, ActionIcon, Tooltip } from "@mantine/core";
import { Carousel } from "@mantine/carousel";
import type { EmblaCarouselType } from "embla-carousel";
import Autoplay from "embla-carousel-autoplay";
import { motion } from "motion/react";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { Card } from "@/components/ui/Card";
import type { Testimonial } from "@/lib/siteContent";

interface TestimonialsSectionProps {
  testimonials: Testimonial[];
}

export default function TestimonialsSection({ testimonials }: TestimonialsSectionProps) {
  const emblaRef = useRef<EmblaCarouselType | null>(null);
  const autoplay = useRef(Autoplay({ delay: 4200, stopOnInteraction: true }));
  const [activeIndex, setActiveIndex] = useState(0);

  if (testimonials.length === 0) return null;

  return (
    <section className="py-20 bg-slate-50 dark:bg-slate-950 transition-colors duration-500">
      <Container size="lg">
        <Stack gap="xs" align="center" mb={40}>
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center">
            What families and teachers say
          </Title>
          <Text c="dimmed" ta="center" maw={560}>
            Real feedback from the students, parents, and teachers already learning and
            teaching on Flextudy.
          </Text>
        </Stack>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        >
          {/* Controls + indicator dots live below the cards in normal page
              flow, not floating over the quote text or the card border. */}
          <Carousel
            slideSize={{ base: "88%", sm: "60%", md: "42%" }}
            slideGap="lg"
            withControls={false}
            withIndicators={false}
            emblaOptions={{ loop: true, align: "start" }}
            plugins={[autoplay.current]}
            getEmblaApi={(embla) => {
              emblaRef.current = embla;
              embla.on("select", () => setActiveIndex(embla.selectedScrollSnap()));
            }}
          >
            {testimonials.map((t, i) => (
              <Carousel.Slide key={t.name}>
                <Card
                  style={{
                    height: 220,
                    display: "flex",
                    transform: i === activeIndex ? "scale(1)" : "scale(0.94)",
                    opacity: i === activeIndex ? 1 : 0.6,
                    transition: "transform 250ms ease, opacity 250ms ease",
                  }}
                >
                  <Stack justify="space-between" h="100%" gap="md">
                    <Stack gap="xs">
                      <Rating value={5} readOnly size="sm" color="ocean" />
                      <Text size="sm" lineClamp={4} style={{ fontStyle: "italic" }}>
                        &ldquo;{t.quote}&rdquo;
                      </Text>
                    </Stack>
                    <Group gap="sm">
                      <Avatar radius="xl" color="ocean" variant="light">
                        {t.name.charAt(0)}
                      </Avatar>
                      <Stack gap={0}>
                        <Text fw={600} size="sm">
                          {t.name}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {t.role}
                        </Text>
                      </Stack>
                    </Group>
                  </Stack>
                </Card>
              </Carousel.Slide>
            ))}
          </Carousel>

          <Group justify="center" gap="lg" mt="lg">
            <Tooltip label="Previous testimonial" withArrow>
              <ActionIcon
                size="lg"
                radius="xl"
                variant="light"
                color="ocean"
                onClick={() => emblaRef.current?.scrollPrev()}
                aria-label="Previous testimonial"
              >
                <IconChevronLeft size={18} />
              </ActionIcon>
            </Tooltip>

            <Group gap={6}>
              {testimonials.map((t, i) => (
                <Tooltip key={t.name} label={t.name} withArrow openDelay={300}>
                  <button
                    onClick={() => emblaRef.current?.scrollTo(i)}
                    aria-label={`Go to testimonial ${i + 1}`}
                    style={{
                      width: i === activeIndex ? 20 : 8,
                      height: 8,
                      borderRadius: 9999,
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                      backgroundColor: i === activeIndex ? "var(--mantine-color-ocean-6)" : "var(--mantine-color-gray-4)",
                      transition: "width 150ms ease, background-color 150ms ease",
                    }}
                  />
                </Tooltip>
              ))}
            </Group>

            <Tooltip label="Next testimonial" withArrow>
              <ActionIcon
                size="lg"
                radius="xl"
                variant="light"
                color="ocean"
                onClick={() => emblaRef.current?.scrollNext()}
                aria-label="Next testimonial"
              >
                <IconChevronRight size={18} />
              </ActionIcon>
            </Tooltip>
          </Group>
        </motion.div>
      </Container>
    </section>
  );
}
