"use client";
// Identical in teach, class and admin: change all three. The workflows are in lib/workflows.ts, one list per portal.
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight } from "@tailgrids/icons";
import { Mascot } from "@/components/mascot/Mascot";
import { Page } from "@/components/workspace/Page";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ACTIONS, FLOWS } from "@/lib/workflows";
import { setFlow } from "./FlowBar";

const CARD = "raise rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
const TILE = "flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#11224E] text-white dark:bg-[#F87B1B]";

/** The things people do most, one tap from the dashboard. Each opens its own screen. */
export function QuickActions({ limit = 6 }: { limit?: number }) {
    return (
        <section aria-label="Quick actions" className="min-w-0">
            <div className="mb-3 flex items-baseline justify-between gap-4 px-1"><h2 className="font-bold text-[#11224E] dark:text-white">What do you want to do?</h2>{limit < ACTIONS.length && <Link href="/workflows" className="shrink-0 text-sm font-semibold text-[#11224E] hover:underline dark:text-white">All workflows</Link>}</div>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {ACTIONS.slice(0, limit).map((a) => (
                    <li key={a.label}><Link href={a.href} className={`${CARD} group flex h-full flex-col gap-3 p-4 transition-colors hover:border-[#11224E] dark:hover:border-slate-500`}><span className={`${TILE} depth-tile`}><a.icon size={20} /></span><span className="text-sm font-semibold leading-snug text-[#11224E] dark:text-white">{a.label}</span></Link></li>
                ))}
            </ul>
        </section>
    );
}

export function WorkflowList() {
    return (
        <Page>
            <QuickActions limit={ACTIONS.length} />
            <section>
                <h2 className="mb-3 mt-4 px-1 font-bold text-[#11224E] dark:text-white">Step by step</h2>
                <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {FLOWS.map((f) => (
                        <li key={f.key}>
                            <Link href={`/workflows/${f.key}`} className={`${CARD} group flex h-full items-start gap-4 p-5 transition-colors hover:border-[#11224E] dark:hover:border-slate-500`}>
                                <span className={`${TILE} depth-tile`}><f.icon size={20} /></span>
                                <span className="min-w-0 flex-1"><span className="block text-lg font-bold leading-snug text-[#11224E] dark:text-white">{f.title}</span><span className="mt-1 block text-sm text-slate-600 dark:text-slate-300">{f.purpose}</span><span className="mt-3 block text-xs font-medium text-slate-500 dark:text-slate-400">{f.steps.length} steps: {f.steps.map((s) => s.title.toLowerCase()).join(", ")}</span></span>
                                <ChevronRight size={18} className="mt-1 shrink-0 text-slate-400" />
                            </Link>
                        </li>
                    ))}
                </ul>
            </section>
        </Page>
    );
}

export function WorkflowScreen() {
    const { key } = useParams<{ key: string }>(), done = useSearchParams().get("done") === "1", router = useRouter();
    const flow = FLOWS.find((f) => f.key === key);
    if (!flow) return <Page><EmptyState pose="lost" title="This workflow does not exist" action={<Button onClick={() => router.push("/workflows")}>All workflows</Button>} /></Page>;
    const start = (step: number) => { setFlow({ key: flow.key, step }); router.push(flow.steps[step].href); };
    return (
        <div className="screen">
            <header className="screen-band">
                <div className="mx-auto flex w-full max-w-[820px] items-end justify-between gap-6">
                    <div className="min-w-0 pb-6">
                        <Link href="/workflows" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/30 pl-2.5 pr-3.5 text-sm font-semibold text-white hover:border-white hover:bg-white/10"><ArrowLeft size={17} /> All workflows</Link>
                        <h1 className="mt-4 text-[1.75rem] font-black leading-tight tracking-tight text-white sm:text-[2.125rem]">{done ? `Done: ${flow.title.toLowerCase()}` : flow.title}</h1>
                        <p className="mt-1.5 text-sm text-white/75">{done ? "That was the last step. You can go back to any of them." : flow.purpose}</p>
                    </div>
                    <Mascot pose={done ? "cheer" : "point"} size={108} onNavy className="mb-[-6px] mr-2 hidden sm:block" />
                </div>
            </header>
            <div className="screen-sheet">
                <div className="raise screen-card mx-auto w-full max-w-[820px] p-5 sm:p-8">
                    <ol className="flex flex-col">
                        {flow.steps.map((s, i) => (
                            <li key={s.title} className="relative flex gap-4 pb-7 last:pb-0">
                                {i < flow.steps.length - 1 && <span aria-hidden className="absolute bottom-0 left-[17px] top-9 w-0.5 bg-slate-200 dark:bg-slate-700" />}
                                <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[#11224E] text-sm font-bold tabular-nums text-white dark:bg-[#F87B1B]">{i + 1}</span>
                                <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-1">
                                    <div className="min-w-0 flex-1 basis-64"><h2 className="font-bold text-[#11224E] dark:text-white">{s.title}</h2><p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{s.help}</p></div>
                                    <Button size="sm" variant="outline" onClick={() => start(i)} aria-label={`Open step ${i + 1}: ${s.title}`}>Open</Button>
                                </div>
                            </li>
                        ))}
                    </ol>
                    <div className="screen-actions !mt-8">{done ? <Button onClick={() => router.push("/workflows")}>All workflows</Button> : <Button onClick={() => start(0)}>Start with step 1</Button>}</div>
                </div>
            </div>
        </div>
    );
}
