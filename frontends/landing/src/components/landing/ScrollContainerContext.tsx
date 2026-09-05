"use client";

import { createContext, useContext, useRef, type RefObject } from "react";

// The header is `position: fixed` to the viewport, but the actual scrolling
// element is the <main> LandingShell renders below it (see ScrollRoot) — not
// window/body. Without this, a native scrollbar drawn by the OS/browser as an
// overlay (drawn on top of content rather than reserving layout width, the
// default on macOS/mobile and some Windows configs) renders across the fixed
// header too, since window/body would otherwise be the thing scrolling.
// Giving <main> its own scrollbar means that scrollbar's track starts below
// the header, never overlapping it, regardless of how the OS renders it.
//
// Tier B scroll-linked motion (useScrollReveal.ts) and ScrollToTopButton need
// to target this same element instead of the window, hence the context.
const ScrollContainerContext = createContext<RefObject<HTMLDivElement | null> | null>(null);

export function useScrollContainerRef() {
  return useContext(ScrollContainerContext);
}

export function ScrollContainerProvider({
  containerRef,
  children,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  return <ScrollContainerContext.Provider value={containerRef}>{children}</ScrollContainerContext.Provider>;
}
