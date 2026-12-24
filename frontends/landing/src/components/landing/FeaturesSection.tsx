"use client";

import type { ComponentType, SVGProps } from "react";
import {
    WaveformLines,
    Hat1,
    BarChartSquare,
    Message1,
    Video,
    Shield1Check,
    ArrowRight,
} from "@tailgrids/icons";
import { SectionFrame } from "@/components/ui/SectionFrame";
import { Tilt } from "@/components/three/Tilt";
import { useLandingSection } from "@/hooks/useSiteContent";

type Tone = "orange" | "navy" | "emerald" | "amber" | "rose" | "violet";

interface Feature {
    iconKey: string;
    tone: Tone;
    title: string;
    description: string;
    link: string;
}

const ICON_MAP: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
    WaveformLines,
    Hat1,
    BarChartSquare,
    Message1,
    Video,
    Shield1Check,
};

const DEFAULT_FEATURES: Feature[] = [
    {
        iconKey: "WaveformLines",
        tone: "orange",
        title: "Live interactive smart-classes",
        description: "LiveKit classrooms with a shared whiteboard - real-time polls, live derivations and screenshare, synced to every student's device.",
        link: "Explore live classrooms",
    },
    {
        iconKey: "Hat1",
        tone: "navy",
        title: "Expert Commerce faculty",
        description: "Led by named subject chairs across Accounts, Business Studies, Economics and Applied Maths - permanent faculty, not rotating assistants.",
        link: "View faculty council",
    },
    {
        iconKey: "BarChartSquare",
        tone: "emerald",
        title: "Test series & weak-point analysis",
        description: "Objective and subjective test series with topic-tagged questions, so every student sees exactly which topic is holding their score back.",
        link: "See the test engine",
    },
    {
        iconKey: "Message1",
        tone: "violet",
        title: "Doubt desk, same-day resolution",
        description: "Post a question with a file attachment to the doubt queue - teachers track it New to Resolved, right inside the class workflow.",
        link: "See doubt workflow",
    },
    {
        iconKey: "Video",
        tone: "amber",
        title: "Every class, auto-recorded",
        description: "No student misses a lecture - every live session records automatically and lands in that batch's course library within minutes.",
        link: "Browse recordings library",
    },
    {
        iconKey: "Shield1Check",
        tone: "rose",
        title: "Certificates & credentialing",
        description: "Batch-completion and merit certificates, issued manually or auto-triggered by attendance and score thresholds.",
        link: "View certificate program",
    },
];

/** Where each feature's link goes. An admin can add features with other icons: those lead to admissions. */
const HREF: Record<string, string> = { WaveformLines: "/courses", Hat1: "/team", BarChartSquare: "/results", Message1: "/contact", Video: "/courses", Shield1Check: "/about" };

export default function FeaturesSection() {
    const features = useLandingSection("home", "features", DEFAULT_FEATURES);
    if (!features) return null;
    return (
        <SectionFrame
            id="features"
            label="Platform"
            title="Six parts of one connected system"
            intro="Live teaching, content, attendance, tests and fees run on one platform - no stitched-together tools, no rote-memorisation gimmicks."
            tone="surface"
        >
            <ul className="grid gap-5 sm:grid-cols-2">
                {features.map(({ iconKey, title, description, link }) => {
                    const Icon = ICON_MAP[iconKey] ?? Shield1Check;
                    return (
                        <li key={title}>
                            <Tilt className="raise h-full rounded-2xl" max={6}>
                                <a href={HREF[iconKey] ?? "/register"} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 transition-colors hover:border-[#11224E]">
                                    <span className="depth-tile tilt-lift flex h-12 w-12 items-center justify-center rounded-xl bg-[#11224E] text-white"><Icon className="h-6 w-6" /></span>
                                    <h3 className="mt-5 text-lg font-black leading-snug text-[#11224E]">{title}</h3>
                                    <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">{description}</p>
                                    <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-[#11224E] group-hover:underline">{link} <ArrowRight className="h-4 w-4" /></span>
                                </a>
                            </Tilt>
                        </li>
                    );
                })}
            </ul>
        </SectionFrame>
    );
}
