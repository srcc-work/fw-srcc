"use client";
// Identical in teach, class and admin: change all three. The steps are in lib/helpArticles.ts, one list per portal.
import Link from "next/link";
import { ArrowRight, CheckCircle1 } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { usePortalData } from "@/hooks/usePortalApi";
import { PORTAL } from "@/hooks/usePortalToken";
import { FIRST_STEPS } from "@/lib/helpArticles";

/** First steps, ticked from what is really in the system. Goes away by itself once all are done. */
export function GettingStarted() {
    const { data } = usePortalData<{ steps: { key: string; done: boolean }[] }>(`/getting-started?as=${PORTAL}`);
    const steps = (data?.steps ?? []).flatMap((s) => (FIRST_STEPS[s.key] ? [{ ...FIRST_STEPS[s.key], ...s }] : []));
    const done = steps.filter((s) => s.done).length;
    if (!steps.length || done === steps.length) return null;
    const next = steps.find((s) => !s.done)!;
    return (
        <section aria-label="Getting started" className="raise rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-4">
                <Mascot pose={done > steps.length / 2 ? "cheer" : "wave"} size={76} />
                <div className="min-w-0 flex-1">
                    <h2 className="font-bold text-[#11224E] dark:text-white">Getting started: {done} of {steps.length} done</h2>
                    <div role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done} aria-label="Steps done" className="mt-2 h-2 max-w-md rounded-full bg-slate-200 dark:bg-slate-700"><div className="h-full rounded-full bg-[#F87B1B] transition-[width] duration-500" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Next: {next.label.toLowerCase()}</p>
                </div>
            </div>
            <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {steps.map((s) => (
                    <li key={s.key}>
                        <Link href={s.href} className={`flex h-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors ${s.done ? "border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400" : "border-slate-300 text-[#11224E] hover:border-[#11224E] dark:border-slate-700 dark:text-white dark:hover:border-[#F87B1B]"}`}>
                            {s.done ? <CheckCircle1 size={18} className="shrink-0 text-emerald-600 dark:text-emerald-400" /> : <span className="size-[18px] shrink-0 rounded-full border-2 border-slate-300 dark:border-slate-600" />}
                            <span className="flex-1">{s.label}</span>{!s.done && <ArrowRight size={14} className="shrink-0" />}
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
