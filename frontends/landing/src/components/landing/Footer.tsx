"use client";

import Link from "next/link";
import { Container, Group, Text, Divider, Stack, ActionIcon, Tooltip } from "@mantine/core";
import {
  IconBrandFacebook,
  IconBrandInstagram,
  IconBrandX,
  IconBrandLinkedin,
  IconBrandYoutube,
  IconMail,
} from "@tabler/icons-react";
import { useLandingModals } from "./LandingModalContext";
import { AddressMap } from "./AddressMap";
import type { SiteContent } from "@/lib/siteContent";

// Real, crawlable outbound links to the other platforms — Google can't
// follow the Book-a-Demo/Teach-With-Us buttons below (they're client-side
// modal triggers, not pages), so this is the actual link signal telling
// Google's crawler the site's breadth (student/teacher/parent portals),
// even though each of those apps sets its own noindex (they're login-gated
// dashboards, not content meant to appear in search results themselves).
const PLATFORM_LINKS = [
  { label: "Student Portal (Learn)", href: process.env.NEXT_PUBLIC_STUDENT_URL || "http://localhost:3008" },
  { label: "Teacher Portal (Host)", href: process.env.NEXT_PUBLIC_TEACHER_URL || "http://localhost:3007" },
  { label: "Parent Portal", href: process.env.NEXT_PUBLIC_PARENT_URL || "http://localhost:3016" },
  { label: "Log In", href: process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:3006" },
];

// Fixed allowlist — social_links.platform is a DB value, resolved to a real
// Tabler icon component here rather than ever being stored/executed as code.
// Unrecognized platform keys are skipped, never rendered iconless.
const SOCIAL_ICON_MAP: Record<string, React.ComponentType<{ size?: number }>> = {
  facebook: IconBrandFacebook,
  instagram: IconBrandInstagram,
  x: IconBrandX,
  linkedin: IconBrandLinkedin,
  youtube: IconBrandYoutube,
};

const FALLBACK_EMAIL = "hello@flextudy.com";

interface FooterProps {
  siteContent?: SiteContent | null;
}

export default function Footer({ siteContent }: FooterProps) {
  const { openBookDemo, openTeachWithUs } = useLandingModals();
  const socialLinks = siteContent?.socialLinks ?? [];
  const settings = siteContent?.settings;
  const contactEmail = settings?.contactEmail || FALLBACK_EMAIL;

  return (
    <footer className="bg-slate-950 text-slate-400 pt-14 pb-8">
      <Container size="lg">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-10 pb-10">
          <Stack gap="sm">
            <Text fw={800} c="white" size="lg">
              Flex<span className="text-[#38BDF8]">tudy</span>
            </Text>
            <Text size="sm" c="dimmed" maw={260}>
              Live 1:1 and group online tutoring with real teachers - book a free demo class in minutes.
            </Text>
            <Group gap="xs" mt={4}>
              {socialLinks.map(({ id, platform, label, href }) => {
                const Icon = SOCIAL_ICON_MAP[platform];
                if (!Icon) return null;
                return (
                  <Tooltip key={id} label={label} withArrow>
                    <ActionIcon
                      component="a"
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="light"
                      color="gray"
                      radius="xl"
                      size="lg"
                      className="!bg-white/[0.07] !text-slate-300 hover:!text-white hover:!bg-sky-500/20 transition-colors"
                      aria-label={label}
                    >
                      <Icon size={18} />
                    </ActionIcon>
                  </Tooltip>
                );
              })}
            </Group>
          </Stack>

          <Stack gap="xs">
            <Text fw={700} c="white" size="sm" tt="uppercase" mb={4}>
              Company
            </Text>
            <Link href="/" className="hover:text-white transition-colors text-sm">Home</Link>
            <Link href="/about" className="hover:text-white transition-colors text-sm">About Us</Link>
            <Link href="/contact" className="hover:text-white transition-colors text-sm">Contact</Link>
          </Stack>

          <Stack gap="xs">
            <Text fw={700} c="white" size="sm" tt="uppercase" mb={4}>
              Get Started
            </Text>
            <button onClick={openBookDemo} className="hover:text-white transition-colors text-sm text-left">
              Book a Free Demo
            </button>
            <button onClick={openTeachWithUs} className="hover:text-white transition-colors text-sm text-left">
              Teach With Us
            </button>
          </Stack>

          <Stack gap="xs">
            <Text fw={700} c="white" size="sm" tt="uppercase" mb={4}>
              Platforms
            </Text>
            {PLATFORM_LINKS.map((p) => (
              <a
                key={p.label}
                href={p.href}
                className="hover:text-white transition-colors text-sm"
              >
                {p.label}
              </a>
            ))}
          </Stack>

          <Stack gap="xs">
            <Text fw={700} c="white" size="sm" tt="uppercase" mb={4}>
              Contact
            </Text>
            <a href={`mailto:${contactEmail}`} className="hover:text-white transition-colors text-sm flex items-center gap-2">
              <IconMail size={14} /> {contactEmail}
            </a>
          </Stack>
        </div>

        <div className="pb-10 max-w-sm">
          <Text fw={700} c="white" size="sm" tt="uppercase" mb="sm">
            Visit Us
          </Text>
          <div className="[&_p]:!text-slate-400">
            <AddressMap compact address={settings?.officeAddress} lat={settings?.officeLat} lng={settings?.officeLng} />
          </div>
        </div>

        <Divider color="dark.5" />
        <Group justify="space-between" wrap="wrap" gap="md" pt="md">
          <Text size="xs" c="dimmed">
            © {new Date().getFullYear()} Flextudy. All rights reserved.
          </Text>
          <Text size="xs" c="dimmed">
            Made for students who deserve a real teacher, live.
          </Text>
        </Group>
      </Container>
    </footer>
  );
}
