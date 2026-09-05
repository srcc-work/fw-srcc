import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "About Us",
    description:
        "Learn about Flextudy's mission to connect students with real teachers for live, personalized online tutoring.",
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
    return children;
}
