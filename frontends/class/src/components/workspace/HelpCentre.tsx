"use client";
// Identical in teach, class and admin: change all three. The answers are in lib/helpArticles.ts, one per portal.
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, ChevronDown, Search1 } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { EmptyState } from "@/components/ui/EmptyState";
import { TextInput } from "@/components/ui/FormFields";
import { HELP, HELP_CONTACT } from "@/lib/helpArticles";
import { GettingStarted } from "./GettingStarted";
import { Page, Tabs } from "./Page";

export function HelpCentre() {
    const [search, setSearch] = useState("");
    const [topic, setTopic] = useState("");
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    const found = HELP.filter((a) => (!topic || a.topic === topic) && words.every((w) => `${a.question} ${a.steps.join(" ")} ${a.topic}`.toLowerCase().includes(w)));
    return (
        <Page>
            <section className="raise flex items-center gap-6 rounded-3xl bg-[#11224E] p-5 text-white dark:bg-[#152a5e] sm:p-8">
                <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-bold sm:text-2xl">What do you want to do?</h2>
                    <p className="mt-1 text-sm text-white/80">Penny knows where everything is. Type a word such as {HELP_CONTACT.example}.</p>
                    <div className="mt-4 max-w-md text-slate-900 dark:text-white"><TextInput placeholder="Search help" leftSection={<Search1 size={16} />} value={search} onChange={setSearch} /></div>
                </div>
                <Mascot pose={found.length === 0 ? "lost" : search ? "search" : "wave"} size={130} onNavy className="hidden sm:block" />
            </section>
            <GettingStarted />
            <Tabs label="Topic" value={topic} onChange={setTopic} items={[{ value: "", label: "All" }, ...[...new Set(HELP.map((a) => a.topic))].map((t) => ({ value: t, label: t }))]} />
            {found.length === 0 ? <EmptyState pose="search" title="No answer found" description="Try another word, or choose All." /> : (
                <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
                    {found.map((a) => (
                        <details key={a.question} className="group raise rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-sm font-semibold text-[#11224E] dark:text-white [&::-webkit-details-marker]:hidden">{a.question}<ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" /></summary>
                            <div className="px-5 pb-5">
                                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-200">{a.steps.map((s) => <li key={s}>{s}</li>)}</ol>
                                {a.href && <Link href={a.href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[#11224E] underline-offset-4 hover:underline dark:text-white">{a.linkLabel ?? "Open the page"} <ArrowRight size={14} /></Link>}
                            </div>
                        </details>
                    ))}
                </div>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-300">{HELP_CONTACT.text} <Link href={HELP_CONTACT.href} className="font-semibold text-[#11224E] underline underline-offset-4 dark:text-white">{HELP_CONTACT.linkLabel}</Link></p>
        </Page>
    );
}
