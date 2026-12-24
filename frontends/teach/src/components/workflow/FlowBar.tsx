"use client";
// Identical in teach, class and admin: change all three.
import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, Close2 } from "@tailgrids/icons";
import { FLOWS } from "@/lib/workflows";

const KEY = "srcc-flow", EVENT = "srcc-flow-changed";
type Running = { key: string; step: number } | null;

const read = () => { try { return sessionStorage.getItem(KEY) ?? ""; } catch { return ""; } };
export function setFlow(flow: Running) {
    try { if (flow) sessionStorage.setItem(KEY, JSON.stringify(flow)); else sessionStorage.removeItem(KEY); } catch { /* private window: the steps still open, only the bar is missing */ }
    window.dispatchEvent(new Event(EVENT));
}
const parse = (raw: string): Running => { try { return raw ? JSON.parse(raw) : null; } catch { return null; } };
const subscribe = (cb: () => void) => { window.addEventListener(EVENT, cb); return () => window.removeEventListener(EVENT, cb); };

/** Stays on top while someone follows a workflow: which step this is, and the way to the next one. Kept for this tab only. */
export function FlowBar() {
    const router = useRouter(), pathname = usePathname();
    const running = parse(useSyncExternalStore(subscribe, read, () => ""));
    const flow = FLOWS.find((f) => f.key === running?.key);
    const listed = pathname.startsWith("/workflows");
    const next = flow && running ? flow.steps[running.step + 1] : undefined;
    useEffect(() => { if (next) router.prefetch(next.href); }, [next, router]);
    if (!flow || !running || listed) return null;
    const step = flow.steps[running.step];
    if (!step) return null;
    const go = (to: number) => {
        if (to >= flow.steps.length) { setFlow(null); router.push(`/workflows/${flow.key}?done=1`); return; }
        setFlow({ key: flow.key, step: to });
        router.push(flow.steps[to].href);
    };
    return (
        <div role="region" aria-label="Workflow" className="sticky top-0 z-30 border-b border-[#c95f0c] bg-[#F87B1B] text-[#11224E]">
            <div className="mx-auto flex w-full max-w-[1280px] items-center gap-3 px-4 py-2 sm:px-6">
                <p className="min-w-0 flex-1 text-sm leading-snug"><span className="font-black">{flow.title}</span><span className="hidden sm:inline">, step {running.step + 1} of {flow.steps.length}</span><span className="block truncate font-medium">{step.title}: {step.help}</span></p>
                {running.step > 0 && <button type="button" onClick={() => go(running.step - 1)} aria-label="Previous step" title="Previous step" className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#11224E] hover:bg-[#11224E] hover:text-white"><ArrowLeft size={16} /></button>}
                <button type="button" onClick={() => go(running.step + 1)} className="inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg bg-[#11224E] px-3.5 text-sm font-semibold text-white hover:bg-[#0A1836]">{next ? <>Next step <ArrowRight size={15} /></> : <>Finish <Check size={15} /></>}</button>
                <button type="button" onClick={() => setFlow(null)} aria-label="Stop this workflow" title="Stop this workflow" className="flex size-9 shrink-0 items-center justify-center rounded-lg hover:bg-[#11224E] hover:text-white"><Close2 size={16} /></button>
            </div>
        </div>
    );
}
