import type { Metadata } from "next";

export const metadata: Metadata = { title: "Cohorts" };

export default function CohortsLayout({ children }: { children: React.ReactNode }) {
    return children;
}
