"use client";

import { createContext, useContext, useState } from "react";
import BookDemoModal from "./BookDemoModal";
import TeachWithUsModal from "./TeachWithUsModal";

interface LandingModalContextValue {
  openBookDemo: () => void;
  openTeachWithUs: () => void;
  // A monotonically-incrementing counter (not a boolean) so two successive
  // submissions in a row each register as a distinct celebrate trigger, even
  // if Hero's own celebrate window from the first one hasn't ended yet.
  celebrateSignal: number;
  triggerCelebrate: () => void;
}

const LandingModalContext = createContext<LandingModalContextValue | null>(null);

export function useLandingModals() {
  const ctx = useContext(LandingModalContext);
  if (!ctx) throw new Error("useLandingModals must be used within LandingModalProvider");
  return ctx;
}

export function LandingModalProvider({ children }: { children: React.ReactNode }) {
  const [bookDemoOpen, setBookDemoOpen] = useState(false);
  const [teachWithUsOpen, setTeachWithUsOpen] = useState(false);
  const [celebrateSignal, setCelebrateSignal] = useState(0);

  return (
    <LandingModalContext.Provider
      value={{
        openBookDemo: () => setBookDemoOpen(true),
        openTeachWithUs: () => setTeachWithUsOpen(true),
        celebrateSignal,
        triggerCelebrate: () => setCelebrateSignal((n) => n + 1),
      }}
    >
      {children}
      <BookDemoModal opened={bookDemoOpen} onClose={() => setBookDemoOpen(false)} />
      <TeachWithUsModal opened={teachWithUsOpen} onClose={() => setTeachWithUsOpen(false)} />
    </LandingModalContext.Provider>
  );
}
