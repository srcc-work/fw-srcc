"use client";
// Identical in teach, class and admin: change all three.
import { useRef, useState, type ReactNode } from "react";
import { Check } from "@tailgrids/icons";
import { Button } from "./Button";

export interface FormStep {
    title: string;
    /** One line telling what to fill in here. */
    hint?: string;
    content: ReactNode;
    /** What is still wrong on this step, in plain words. Nothing means it is fine. */
    check?: () => string | null | undefined | false;
}

/** A long form, one step at a time. Finished steps can be opened again; the last button saves everything. */
export function StepForm({ steps, submitLabel, saving, error, onSubmit, onCancel }: {
    steps: FormStep[]; submitLabel: string; saving?: boolean; error?: string | null; onSubmit: () => void; onCancel: () => void;
}) {
    const [at, setAt] = useState(0), [reached, setReached] = useState(0), [problem, setProblem] = useState<string | null>(null);
    const top = useRef<HTMLDivElement>(null);
    const step = steps[at], last = at === steps.length - 1;
    const show = (i: number) => { setAt(i); setReached((r) => Math.max(r, i)); setProblem(null); top.current?.closest("main")?.scrollTo({ top: 0 }); };
    const go = (to: number) => {
        for (let i = at; i < to; i++) {
            const wrong = steps[i].check?.();
            if (wrong) { if (i !== at) show(i); setProblem(wrong); return false; }
        }
        show(to);
        return true;
    };
    const finish = () => { const i = steps.findIndex((s) => s.check?.()); if (i >= 0) { show(i); setProblem(steps[i].check!() || null); } else { setProblem(null); onSubmit(); } };
    return (
        <form noValidate onSubmit={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); if (saving) return; if (last) finish(); else go(at + 1); }}>
            <div ref={top} className="lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-10">
                <ol className="mb-6 flex gap-2 lg:mb-0 lg:flex-col lg:gap-1" aria-label="Steps">
                    {steps.map((s, i) => {
                        const on = i === at, done = i < at || (i <= reached && !on);
                        return (
                            <li key={s.title} className="flex-1 lg:flex-none">
                                <button type="button" disabled={i > reached + 1} aria-current={on ? "step" : undefined} onClick={() => (i > at ? go(i) : show(i))} className={`flex w-full flex-col items-center gap-1.5 rounded-xl px-1 py-2 text-center text-xs lg:flex-row lg:gap-3 lg:px-3 lg:text-left lg:text-sm ${on ? "font-bold text-[#11224E] lg:bg-slate-100 dark:text-white dark:lg:bg-slate-800" : "font-medium text-slate-500 enabled:hover:text-[#11224E] dark:text-slate-400 dark:enabled:hover:text-white"}`}>
                                    <span className={`flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums ${on ? "bg-[#F87B1B] text-white" : done ? "bg-[#11224E] text-white dark:bg-slate-600" : "border-2 border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400"}`}>{done ? <Check size={15} /> : i + 1}</span>
                                    <span className={on ? "" : "hidden sm:inline"}>{s.title}</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
                <div className="min-w-0">
                    <h2 className="text-lg font-bold text-[#11224E] dark:text-white">{step.title}</h2>
                    {step.hint && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{step.hint}</p>}
                    <div className="mt-5 flex flex-col gap-4">{step.content}</div>
                    {(problem || error) && <p role="alert" className="mt-5 rounded-xl bg-red-700 px-4 py-3 text-sm font-medium text-white">{problem || error}</p>}
                </div>
            </div>
            <div className="screen-actions !mt-8">
                <span className="mr-auto text-xs font-medium text-slate-500 dark:text-slate-400">Step {at + 1} of {steps.length}</span>
                {at === 0 ? <Button type="button" variant="outline" color="gray" onClick={onCancel} disabled={saving}>Cancel</Button> : <Button type="button" variant="outline" color="gray" onClick={() => show(at - 1)} disabled={saving}>Previous</Button>}
                <Button type="submit" loading={saving}>{last ? submitLabel : "Continue"}</Button>
            </div>
        </form>
    );
}
