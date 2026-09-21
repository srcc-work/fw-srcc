import type { Metadata } from "next";

export const metadata: Metadata = { title: "Recording" };

export default function RecordingViewerLayout({ children }: { children: React.ReactNode }) {
    return children;
}
