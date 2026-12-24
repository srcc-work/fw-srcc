"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ArrowRight, Book4, Comment1, Download1, FileTextMultiple, Globe2, LabelPercent1 } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { PageHeading } from "@/components/nav/PageHeading";
import { BAND_BUTTON } from "@/components/ui/WelcomeBand";
import { Page } from "@/components/workspace/Page";
import { extensionZip } from "@/lib/extensionZip";
import { getApiBaseUrl } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

const TOOLS: { href: string; name: string; text: string; link: string; icon: ReactNode }[] = [
    { href: "/exercises", name: "PDF to test", text: "Upload a question paper. The questions, options and difficulty are filled in, and you check them before students see anything.", link: "Open tests", icon: <FileTextMultiple /> },
    { href: "/tools", name: "Class tools", text: "Calculator, journal, ledger, GST and interest for accounts and maths classes.", link: "Open class tools", icon: <LabelPercent1 /> },
    { href: "/planner", name: "Teaching plan", text: "Plan by day, week, month or year, and copy an older plan.", link: "Open the plan", icon: <Book4 /> },
    { href: "/profile", name: "WhatsApp updates", text: "Get class changes and doubts on WhatsApp. Allow it once in your profile.", link: "Open your profile", icon: <Comment1 /> },
];
const DOES = [
    ["Before class", "Your next class and a reminder 10 minutes ahead, with attendance in two clicks."],
    ["While reading", "Right-click any text to ask AI, make questions, or keep it in your Almira."],
    ["Between classes", "Answer doubts, tick off tasks, and save to your teaching plan."],
    ["While you teach", "The panel closes, the right-click menu goes away and nothing pops up. Google Meet and Zoom in the browser can be added in its settings."],
    ["While recording", "No plugin can see another recording program, such as OBS or QuickTime. Press Hide first: Alt+Shift+H, or Option+Shift+H on a Mac."],
    ["Already have it?", "Download it again, replace the old folder, then press the reload arrow on its card in chrome://extensions."],
];
const STEPS = ["Download the plugin and unzip it. Keep the folder: the browser reads it from there.", "In Chrome or Edge, open chrome://extensions and switch on Developer mode, top right.", "Choose Load unpacked and select the srcc-teacher-plugin folder.", "Click the puzzle icon beside the address bar and pin SRCC Teacher. Stay signed in here and it knows who you are."];

export default function AppsPage() {
    const [busy, setBusy] = useState(false);
    const toast = useNotifications();
    const download = async () => {
        setBusy(true);
        try {
            const res = await fetch("/browser-extension.json");
            if (!res.ok) throw new Error();
            const url = URL.createObjectURL(extensionZip(await res.json(), window.location.origin, getApiBaseUrl()));
            Object.assign(document.createElement("a"), { href: url, download: "srcc-teacher-plugin.zip" }).click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch { toast.show({ color: "red", message: "The plugin could not be downloaded. Please try again." }); } finally { setBusy(false); }
    };
    return (
        <>
            <PageHeading />
            <Page>
                <section className="raise rounded-3xl bg-[#11224E] p-5 text-white dark:bg-[#152a5e] sm:p-8">
                    <div className="flex items-center gap-6">
                        <div className="min-w-0 flex-1">
                            <h2 className="flex items-center gap-2.5 text-xl font-bold sm:text-2xl"><Globe2 size={24} /> Browser plugin</h2>
                            <p className="mt-2 max-w-xl text-sm text-white/85">A side panel for any web page. It hides itself while a live class is open, so students never see it on your shared screen.</p>
                            <button type="button" onClick={download} disabled={busy} className={`${BAND_BUTTON} mt-4`}><Download1 size={16} /> {busy ? "Preparing" : "Download the plugin"}</button>
                        </div>
                        <Mascot pose="search" size={130} onNavy className="hidden sm:block" />
                    </div>
                    <ol className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {STEPS.map((s, i) => <li key={s} className="rounded-xl border border-white/20 p-4 text-sm text-white/90"><span className="mb-2 flex size-7 items-center justify-center rounded-full bg-white text-sm font-bold text-[#11224E]">{i + 1}</span>{s}</li>)}
                    </ol>
                </section>
                <section>
                    <h2 className="mb-3 text-base font-bold text-[#11224E] dark:text-white">What the plugin does</h2>
                    <dl className="raise grid grid-cols-1 gap-x-8 gap-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-3">
                        {DOES.map(([when, what]) => <div key={when}><dt className="font-bold text-[#11224E] dark:text-white">{when}</dt><dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">{what}</dd></div>)}
                    </dl>
                </section>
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
