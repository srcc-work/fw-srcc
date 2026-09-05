import type { Metadata } from "next";

export const metadata: Metadata = { title: "Parents" };

export default function ParentsLayout({ children }: { children: React.ReactNode }) {
    return children;
}
