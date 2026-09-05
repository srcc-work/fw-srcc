"use client";

import { useEffect, useState, type RefObject } from "react";
import { ActionIcon, Transition } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";

// Appears once the user has scrolled past one viewport height, so it never
// competes with the fixed navbar near the top of the page. Tracks the inner
// `.landing-scroll-root` container's scroll position (see LandingShell.tsx)
// instead of window — that's the element that actually scrolls now.
export default function ScrollToTopButton({ containerRef }: { containerRef: RefObject<HTMLDivElement | null> }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => setVisible(el.scrollTop > el.clientHeight * 0.6);
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [containerRef]);

  return (
    <Transition mounted={visible} transition="slide-up" duration={200}>
      {(styles) => (
        <ActionIcon
          style={{ ...styles, position: "fixed", bottom: 24, right: 24, zIndex: 60 }}
          size={48}
          radius="xl"
          color="ocean"
          variant="filled"
          className="shadow-lg"
          aria-label="Scroll to top"
          onClick={() => containerRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <IconArrowUp size={22} />
        </ActionIcon>
      )}
    </Transition>
  );
}
