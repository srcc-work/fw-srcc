"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Book4, Comment1, FileTextMultiple, LabelPercent1 } from "@tailgrids/icons";
import { PluginDownload } from "@/components/PluginDownload";
import { PageHeading } from "@/components/nav/PageHeading";
import { Page } from "@/components/workspace/Page";

const TOOLS: { href: string; name: string; text: string; link: string; icon: ReactNode }[] = [
    { href: "/exercises", name: "PDF to test", text: "Upload a question paper. The questions, options and difficulty are filled in, and you check them before students see anything.", link: "Open tests", icon: <FileTextMultiple /> },
    { href: "/tools", name: "Class tools", text: "Calculator, journal, ledger, GST and interest for accounts and maths classes.", link: "Open class tools", icon: <LabelPercent1 /> },
    { href: "/planner", name: "Teaching plan", text: "Plan by day, week, month or year, and copy an older plan.", link: "Open the plan", icon: <Book4 /> },
    { href: "/profile", name: "WhatsApp updates", text: "Get class changes and doubts on WhatsApp. Allow it once in your profile.", link: "Open your profile", icon: <Comment1 /> },
];
export default function AppsPage() {
    return (
        <>
            <PageHeading />
            <Page>
                <PluginDownload />
                <section>
                    <h2 className="mb-3 text-base font-bold text-[#11224E] dark:text-white">Built into your portal</h2>
                    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {TOOLS.map((t) => (
                            <li key={t.name}>
                                <Link href={t.href} className="raise flex h-full gap-4 rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-[#11224E] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#F87B1B]">
                                    <span className="depth-tile flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#11224E] text-white dark:bg-[#F87B1B] [&>svg]:size-5">{t.icon}</span>
                                    <span><span className="block font-bold text-[#11224E] dark:text-white">{t.name}</span><span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">{t.text}</span><span className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[#11224E] dark:text-white">{t.link} <ArrowRight size={14} /></span></span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </section>
            </Page>
        </>
    );
}
