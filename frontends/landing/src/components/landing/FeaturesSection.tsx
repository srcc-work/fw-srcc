"use client";

import type { ComponentType, SVGProps } from "react";
import {
    WaveformLines,
    Hat1,
    BarChartSquare,
    Message1,
    Video,
    Shield1Check,
} from "@tailgrids/icons";
import { Section } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Card } from "@/components/ui/Card";
import { IconTile } from "@/components/ui/IconTile";
import { LinkRow } from "@/components/ui/LinkRow";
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

export default function FeaturesSection() {
    const features = useLandingSection("home", "features", DEFAULT_FEATURES);
    if (!features) return null;
    return (
        <Section tone="white" id="features">
            <SectionHeading
                eyebrow="Pedagogical architecture"
                title="Six pillars that separate aspirants from rankers"
                subtitle="No shortcuts, no rote-memorization gimmicks - every part of the SRCC learning model is built around one connected system for live teaching, content, attendance, tests and fees."
            />

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {features.map(({ iconKey, tone, title, description, link }) => (
                    <Card key={title} hover padding="lg" className="flex flex-col justify-between">
                        <div className="space-y-4">
                            <IconTile icon={ICON_MAP[iconKey] ?? Shield1Check} tone={tone} size="lg" />
                            <h3 className="font-extrabold text-[#11224E] text-lg">{title}</h3>
                            <p className="text-sm text-slate-500 leading-relaxed">{description}</p>
                        </div>
                        <div className="mt-6">
                            <LinkRow label={link} />
                        </div>
                    </Card>
                ))}
            </div>
        </Section>
    );
}
