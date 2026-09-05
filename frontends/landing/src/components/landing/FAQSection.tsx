"use client";

import { Container, Title, Text, Stack, Accordion } from "@mantine/core";
import { motion } from "motion/react";

const FAQS = [
  {
    question: "Is the first demo class really free?",
    answer:
      "Yes - booking a demo doesn't require a card and there's no obligation to continue. You'll be matched with a real teacher for a full live class covering your child's grade, board, and subject, not a sales call.",
  },
  {
    question: "What's the difference between solo, duo, and squad batches?",
    answer:
      "Solo is a private 1:1 class. Duo pairs your child with one other student (often a friend or sibling) at a lower per-student price. Squad is a small-group batch of up to four students - the most affordable option, still small enough for the teacher to track everyone individually.",
  },
  {
    question: "Can I switch teachers or batch size after the demo?",
    answer:
      "Yes. If the demo teacher isn't the right fit, or you'd rather move from a solo class to a duo/squad batch (or the other way around), just let us know and we'll rematch you before your first paid class.",
  },
  {
    question: "What happens if we miss a scheduled class?",
    answer:
      "Every class - including the whiteboard - is recorded automatically and available to replay from your dashboard. There's no need to reschedule just because you missed a session.",
  },
  {
    question: "Which boards and grades do you cover?",
    answer:
      "CBSE, ICSE, and major state boards, from primary grades through Class 12, across Maths, Science, English, and language subjects. If you don't see your exact board/grade combination in the demo form, mention it in the notes and our team will confirm availability.",
  },
  {
    question: "How do I track my child's progress?",
    answer:
      "The student dashboard shows attendance, exam/assignment scores, and teacher feedback in one place - the same dashboard the student themselves uses to join classes and watch recordings, so parents and students see the same picture.",
  },
];

export default function FAQSection() {
  return (
    <section className="py-20 bg-white dark:bg-slate-900 transition-colors duration-500">
      <Container size="sm">
        <Stack gap="xs" align="center" mb={40}>
          <Title order={2} fz={{ base: 26, md: 32 }} ta="center">
            Frequently asked questions
          </Title>
          <Text c="dimmed" ta="center" maw={520}>
            Still deciding? Here's what most parents ask before booking their first demo.
          </Text>
        </Stack>

        <Accordion variant="separated" radius="lg">
          {FAQS.map((f, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.4, delay: i * 0.06, ease: "easeOut" }}
              style={{ marginBottom: i < FAQS.length - 1 ? "var(--mantine-spacing-md)" : 0 }}
            >
              <Accordion.Item value={`faq-${i}`}>
                <Accordion.Control>
                  <Text fw={600} size="sm">
                    {f.question}
                  </Text>
                </Accordion.Control>
                <Accordion.Panel>
                  <Text size="sm" c="dimmed">
                    {f.answer}
                  </Text>
                </Accordion.Panel>
              </Accordion.Item>
            </motion.div>
          ))}
        </Accordion>
      </Container>
    </section>
  );
}
