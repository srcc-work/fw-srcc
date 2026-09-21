import type { Metadata } from "next";

export const metadata: Metadata = { title: "My Batches" };

export default function BatchesLayout({ children }: { children: React.ReactNode }) {
    return children;
}
