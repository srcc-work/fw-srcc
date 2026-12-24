"use client";
// Identical in teach and admin: change both.
import { useState } from "react";
import { Download1, Globe2 } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { BAND_BUTTON } from "@/components/ui/WelcomeBand";
import { PORTAL } from "@/hooks/usePortalToken";
import { extensionZip, pluginFolder, pluginName } from "@/lib/extensionZip";
import { getApiBaseUrl } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

const ROLE = PORTAL === "ADMIN" ? "ADMIN" : "TEACHER", OFFICE = ROLE === "ADMIN";
const DOES = [
    ["Browser", "Search or type an address, go back and forward, and keep favourites such as NCERT, ICAI and the GST portal. Pages open in the tab beside the panel."],
    ["Board", "A full page with pens, shapes, text and paper for journals, ledgers, balance sheets and graphs. Save all pages to your Almira as one PDF."],
    ["Write on any page", "Mark a website while you explain it, then save a picture of it to your Almira."],
    OFFICE ? ["Today", "Registrations, enquiries, fees and requests that are waiting, and your tasks."] : ["Before class", "Your next class and a reminder 10 minutes ahead, with attendance in two clicks."],
    ["AI and Almira", OFFICE ? "Ask about the page you are reading, and keep pages, text and files in your Almira." : "Ask AI about a page, make questions from it, answer doubts, and keep files in your Almira."],
    ["During a live class", "The panel closes by itself, so students do not see it. The board stays: click the icon, or press Alt+Shift+B (Option+Shift+B on a Mac)."],
    ["While recording", "No plugin can see another recording program, such as OBS or QuickTime. Press Hide first: Alt+Shift+H, or Option+Shift+H on a Mac."],
    ["Already have it?", "Download it again, replace the old folder, then press the reload arrow on its card in chrome://extensions."],
];
const STEPS = ["Download the plugin and unzip it. Keep the folder: the browser reads it from there.", "In Chrome or Edge, open chrome://extensions and switch on Developer mode, top right.", `Choose Load unpacked and select the ${pluginFolder(ROLE)} folder.`, `Click the puzzle icon beside the address bar and pin ${pluginName(ROLE)}. Stay signed in here and it knows who you are.`];

/** The browser plugin: download, how to install it, and what it does. */
export function PluginDownload() {
    const [busy, setBusy] = useState(false);
    const toast = useNotifications();
    const download = async () => {
        setBusy(true);
        try {
            const res = await fetch("/browser-extension.json");
            if (!res.ok) throw new Error();
            const url = URL.createObjectURL(extensionZip(await res.json(), window.location.origin, getApiBaseUrl(), ROLE));
            Object.assign(document.createElement("a"), { href: url, download: `${pluginFolder(ROLE)}.zip` }).click();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch { toast.show({ color: "red", message: "The plugin could not be downloaded. Please try again." }); } finally { setBusy(false); }
    };
    return (
        <>
            <section className="raise rounded-3xl bg-[#11224E] p-5 text-white dark:bg-[#152a5e] sm:p-8">
                <div className="flex items-center gap-6">
                    <div className="min-w-0 flex-1">
                        <h2 className="flex items-center gap-2.5 text-xl font-bold sm:text-2xl"><Globe2 size={24} /> Browser plugin</h2>
                        <p className="mt-2 max-w-xl text-sm text-white/85">A browser bar, a drawing board, AI and your Almira in a panel beside any web page.</p>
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
                <dl className="raise grid grid-cols-1 gap-x-8 gap-y-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
                    {DOES.map(([when, what]) => <div key={when}><dt className="font-bold text-[#11224E] dark:text-white">{when}</dt><dd className="mt-1 text-sm text-slate-600 dark:text-slate-300">{what}</dd></div>)}
                </dl>
            </section>
        </>
    );
}
