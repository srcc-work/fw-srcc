"use client";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { elapsedMs, type Timer } from "./timer";

/** Counts down a stretch of study. The minutes are added when it ends or is stopped. */
export function FocusTimer({ timer, onChange, onFinish }: { timer: Timer | null; onChange: (t: Timer | null) => void; onFinish: () => void }) {
    const [now, setNow] = useState(() => Date.now());
    const end = useRef(onFinish);
    useEffect(() => { end.current = onFinish; });
    useEffect(() => {
        if (!timer || timer.since === null) return;
        const tick = () => { setNow(Date.now()); if (elapsedMs(timer) >= timer.length * 60_000) end.current(); };
        tick();
        const t = setInterval(tick, 1000);
        return () => clearInterval(t);
    }, [timer]);
    const left = timer ? Math.ceil((timer.length * 60_000 - elapsedMs(timer, now)) / 1000) : 0;
    return (
        <Panel title="Study timer">
            {!timer ? <p className="text-sm text-slate-500 dark:text-slate-400">Choose Start on anything in your plan. You study for up to 25 minutes at a time, and the minutes are added for you.</p> : (
                <div>
                    <p className="break-words text-sm font-semibold">{timer.title}</p>
                    <p role="timer" className="my-3 text-5xl font-black tabular-nums tracking-tight text-[#11224E] dark:text-white">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</p>
                    <span className="mb-4 block h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-full bg-[#F87B1B]" style={{ width: `${100 - (left * 100) / (timer.length * 60)}%` }} /></span>
                    <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="outline" onClick={() => { const t = Date.now(); setNow(t); onChange(timer.since === null ? { ...timer, since: t } : { ...timer, ranMs: elapsedMs(timer, t), since: null }); }}>{timer.since === null ? "Go on" : "Pause"}</Button>
                        <Button size="sm" onClick={onFinish}>Stop and save</Button>
                    </div>
                </div>
            )}
        </Panel>
    );
}
