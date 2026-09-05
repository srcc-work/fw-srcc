import type { Metadata } from "next";

export const metadata: Metadata = { title: "Bundles" };

export default function BundlesLayout({ children }: { children: React.ReactNode }) {
    return children;
}
