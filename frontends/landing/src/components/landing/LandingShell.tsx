"use client";

import { useRef } from "react";
import LandingNavbar from "./LandingNavbar";
import Footer from "./Footer";
import ScrollToTopButton from "./ScrollToTopButton";
import { LandingModalProvider } from "./LandingModalContext";
import { ScrollContainerProvider } from "./ScrollContainerContext";
import type { SiteContent } from "@/lib/siteContent";

interface LandingShellProps {
  children: React.ReactNode;
  siteContent?: SiteContent | null;
}

export default function LandingShell({ children, siteContent }: LandingShellProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  return (
    <LandingModalProvider>
      <LandingNavbar />
      <ScrollContainerProvider containerRef={containerRef}>
        {/* This is the real scrolling element — html/body are non-scrolling
            (see globals.css) so the scrollbar's track starts here, below the
            fixed header, and never draws across it. */}
        <main ref={containerRef} className="landing-scroll-root">
          {children}
          <Footer siteContent={siteContent} />
        </main>
        <ScrollToTopButton containerRef={containerRef} />
      </ScrollContainerProvider>
    </LandingModalProvider>
  );
}
