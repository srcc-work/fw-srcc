import type { Metadata } from "next";

export const metadata: Metadata = { title: "Take Exam" };

export default function TakeExamLayout({ children }: { children: React.ReactNode }) {
    return children;
}
