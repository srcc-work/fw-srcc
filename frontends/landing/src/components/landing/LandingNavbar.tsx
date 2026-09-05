"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import { Poppins } from "next/font/google";
import { Group, Button, Burger, Drawer, Stack, Anchor, Tooltip, Divider } from "@mantine/core";
import Logo from "@public/logo.png";
import ThemeToggle from "@/components/ThemeToggle";
import { useLandingModals } from "./LandingModalContext";

const poppins = Poppins({ weight: ["600", "700", "800"], subsets: ["latin"] });

const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export default function LandingNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { openBookDemo, openTeachWithUs } = useLandingModals();
  const authUrl = process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:3006";
  const pathname = usePathname();

  return (
    <header className="fixed top-0 left-0 right-0 h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border-b border-slate-200/50 dark:border-slate-800/50 px-4 lg:px-8 flex items-center justify-between z-50 transition-colors duration-500">
      <Tooltip label="Flextudy home" withArrow>
        <Link href="/" className={`flex items-center gap-2 text-xl tracking-tight ${poppins.className}`}>
          <div
            className="shrink-0 flex items-center justify-center rounded-lg bg-[#010824] dark:bg-transparent"
            style={{ width: 34, height: 34 }}
          >
            <Image src={Logo} alt="Flextudy" width={27} height={27} />
          </div>
          <span className="font-extrabold text-[#0F172A] dark:text-[#E0F2FE] text-[20px]">
            Flex<span className="text-[#0369A1]">tudy</span>
          </span>
        </Link>
      </Tooltip>

      <Group gap="lg" visibleFrom="md">
        {NAV_LINKS.map((link) => {
          const isActive = pathname === link.href;
          return (
            <Anchor
              key={link.href}
              component={Link}
              href={link.href}
              underline="never"
              fw={isActive ? 700 : 500}
              c={isActive ? "ocean.7" : "dimmed"}
              className="hover:!text-[#0369A1] transition-colors relative pb-1"
              style={{
                borderBottom: isActive ? "2px solid #0369A1" : "2px solid transparent",
              }}
            >
              {link.label}
            </Anchor>
          );
        })}
      </Group>

      <Group gap="sm" visibleFrom="md">
        <ThemeToggle />
        <Button component="a" href={authUrl} variant="subtle" color="gray" radius="md">
          Log in
        </Button>
        <Button variant="outline" color="ocean" radius="md" onClick={openTeachWithUs}>
          Teach With Us
        </Button>
        <Button color="ocean" radius="md" onClick={openBookDemo}>
          Book a Demo
        </Button>
      </Group>

      <Group gap="sm" hiddenFrom="md">
        <ThemeToggle />
        <Tooltip label={mobileOpen ? "Close menu" : "Open menu"} withArrow>
          <Burger opened={mobileOpen} onClick={() => setMobileOpen((o) => !o)} aria-label="Toggle navigation" />
        </Tooltip>
      </Group>

      <Drawer opened={mobileOpen} onClose={() => setMobileOpen(false)} title="Menu" position="right" size="xs">
        <Stack gap="md">
          {NAV_LINKS.map((link) => {
            const isActive = pathname === link.href;
            return (
              <Anchor
                key={link.href}
                component={Link}
                href={link.href}
                underline="never"
                fw={isActive ? 700 : 500}
                c={isActive ? "ocean.7" : undefined}
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </Anchor>
            );
          })}
          <Divider />
          <Button component="a" href={authUrl} variant="subtle" color="gray" radius="md" fullWidth>
            Log in
          </Button>
          <Button
            variant="outline"
            color="ocean"
            radius="md"
            fullWidth
            onClick={() => {
              setMobileOpen(false);
              openTeachWithUs();
            }}
          >
            Teach With Us
          </Button>
          <Button
            color="ocean"
            radius="md"
            fullWidth
            onClick={() => {
              setMobileOpen(false);
              openBookDemo();
            }}
          >
            Book a Demo
          </Button>
        </Stack>
      </Drawer>
    </header>
  );
}
