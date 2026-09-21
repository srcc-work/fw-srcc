import type { Metadata } from "next";

export const metadata: Metadata = { title: "Exercise Details" };

export default function ExerciseDetailLayout({ children }: { children: React.ReactNode }) {
    return children;
}
