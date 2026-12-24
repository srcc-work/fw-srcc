"use client";
import { useRef, useState } from "react";
import { AlmiraPicker } from "@/components/almira/AlmiraPicker";
import { Button } from "@/components/ui/Button";
import { Checkbox, NumberInput, SegmentedControl, Textarea } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/portal";
import { useTeacher } from "@/modules/teacher/TeacherContext";

export interface ImportedQuestion { text: string; options: string[]; correctAnswer: string; difficulty: "EASY" | "MEDIUM" | "HARD"; topic: string; explanation: string; answerInSource: boolean }
const LEVELS = [{ value: "ALL", label: "All" }, { value: "EASY", label: "Easy" }, { value: "MEDIUM", label: "Medium" }, { value: "HARD", label: "Hard" }];
const POINTS = { EASY: 1, MEDIUM: 2, HARD: 3 };

/** PDF or pasted text -> reviewed multiple-choice questions, sorted by level. */
export function ImportQuestionsModal({ onAdd, onClose }: { onAdd: (questions: any[]) => void; onClose: () => void }) {
    const token = useTeacher().session?.access_token || "";
    const fileRef = useRef<HTMLInputElement>(null);
    const [mode, setMode] = useState("GENERATE");
    const [file, setFile] = useState<File | null>(null);
    const [text, setText] = useState("");
    const [count, setCount] = useState<Record<"easy" | "medium" | "hard", number | "">>({ easy: 5, medium: 5, hard: 2 });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [found, setFound] = useState<ImportedQuestion[]>([]);
    const [skipped, setSkipped] = useState(0);
    const [off, setOff] = useState<Set<number>>(new Set());
    const [level, setLevel] = useState("ALL");
    const [fromAlmira, setFromAlmira] = useState(false);
    const takeAlmiraFile = async (item: { id: string; name: string }) => {
        setFromAlmira(false); setError(""); setBusy(true);
        try {
            const { downloadUrl } = await apiFetch(`/almira/${item.id}/open`, token);
            const res = await fetch(downloadUrl);
            if (!res.ok) throw new Error("This file could not be read from your Almira.");
            setFile(new File([await res.blob()], item.name, { type: "application/pdf" }));
        } catch (err: any) { setError(err.message || "This file could not be read from your Almira."); } finally { setBusy(false); }
    };
    const chosen = found.filter((_, i) => !off.has(i));

    const read = async () => {
        if (file && file.size > 15 * 1024 * 1024) return setError("This PDF is over 15 MB. Split it and add one part at a time.");
        setBusy(true); setError("");
        try {
            const body = new FormData();
            if (file) body.set("file", file); else body.set("text", text);
            body.set("mode", mode);
            for (const [k, v] of Object.entries(count)) body.set(k, String(v || 0));
            const res = await apiFetch("/teacher/exams/generate-questions", token, { method: "POST", body, signal: AbortSignal.timeout(180_000) });
            setFound(res.questions); setSkipped(res.skipped); setOff(new Set()); setLevel("ALL");
        } catch (err: any) { setError(err.name === "TimeoutError" ? "This took too long. Try a shorter document." : err.message || "Something went wrong. Please try again."); } finally { setBusy(false); }
    };
    const patch = (i: number, p: Partial<ImportedQuestion>) => setFound((f) => f.map((q, n) => (n === i ? { ...q, ...p } : q)));
    const add = () => { onAdd(chosen.map(({ answerInSource, ...q }) => ({ ...q, type: "mcq", points: POINTS[q.difficulty] }))); onClose(); };
    const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#11224E] dark:border-slate-700 dark:bg-slate-900";

    return (
        <Modal opened onClose={onClose} title="Questions from a PDF" size="lg">
            {found.length === 0 ? (
                <div className="flex flex-col gap-5">
                    <SegmentedControl fullWidth value={mode} onChange={setMode} data={[{ value: "GENERATE", label: "Write new questions" }, { value: "EXTRACT", label: "Copy questions already in it" }]} />
                    <div>
                        <input ref={fileRef} type="file" accept="application/pdf,.pdf" className="sr-only" aria-label="PDF file" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(""); e.target.value = ""; }} />
                        <div className="flex flex-wrap items-center gap-3"><Button variant="outline" onClick={() => fileRef.current?.click()}>{file ? "Choose another PDF" : "Choose a PDF"}</Button><Button variant="outline" disabled={busy} onClick={() => setFromAlmira(true)}>From Almira</Button><span className="text-sm text-slate-500">{file ? file.name : "Up to 15 MB. Scanned pages work too."}</span></div>
                    </div>
                    {!file && <Textarea label="Or paste text" minRows={5} value={text} onChange={setText} />}
                    {mode === "GENERATE" && <div className="grid grid-cols-3 gap-3">{(["easy", "medium", "hard"] as const).map((k) => <NumberInput key={k} label={{ easy: "Easy", medium: "Medium", hard: "Hard" }[k]} min={0} max={40} value={count[k]} onChange={(v) => setCount((c) => ({ ...c, [k]: v }))} />)}</div>}
                    <p className="text-xs text-slate-500">The document is sent to OpenAI to be read. Do not use files with students&apos; personal details.</p>
                    {error && <p role="alert" className="text-sm font-semibold text-red-600">{error}</p>}
                    <div className="flex items-center justify-end gap-3">{busy && <span role="status" className="text-sm text-slate-500">Reading the document. This can take a minute or two.</span>}<Button loading={busy} disabled={!file && text.trim().length < 100} onClick={read}>Get questions</Button></div>
                </div>
            ) : (
                <div className="flex flex-col gap-4">
                    <p className="text-sm">Check every answer before you use it: AI makes mistakes.{skipped > 0 ? ` ${skipped} unclear questions were left out.` : ""}</p>
                    <SegmentedControl value={level} onChange={setLevel} data={LEVELS.map((l) => ({ ...l, label: `${l.label} ${l.value === "ALL" ? found.length : found.filter((q) => q.difficulty === l.value).length}` }))} />
                    <ol className="divide-y divide-slate-200 dark:divide-slate-800">
                        {found.map((q, i) => (level === "ALL" || q.difficulty === level) && (
                            <li key={i} className={`space-y-3 py-5 ${off.has(i) ? "opacity-50" : ""}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <Checkbox label={`Use question ${i + 1}`} checked={!off.has(i)} onChange={(v) => setOff((s) => { const n = new Set(s); if (v) n.delete(i); else n.add(i); return n; })} />
                                    <select aria-label={`Level of question ${i + 1}`} value={q.difficulty} onChange={(e) => patch(i, { difficulty: e.target.value as ImportedQuestion["difficulty"] })} className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900">{LEVELS.slice(1).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</select>
                                </div>
                                <textarea aria-label={`Question ${i + 1}`} rows={2} className={field} value={q.text} onChange={(e) => patch(i, { text: e.target.value })} />
                                <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-1 text-xs text-slate-500">Select the right answer</legend>
                                    {q.options.map((o, n) => (
                                        <div key={n} className="flex items-center gap-2">
                                            <input type="radio" name={`answer-${i}`} aria-label={`Option ${n + 1} is right`} checked={q.correctAnswer === o} onChange={() => patch(i, { correctAnswer: o })} />
                                            <input aria-label={`Option ${n + 1}`} className={field} value={o} onChange={(e) => patch(i, { options: q.options.map((x, m) => (m === n ? e.target.value : x)), ...(q.correctAnswer === o ? { correctAnswer: e.target.value } : {}) })} />
                                        </div>
                                    ))}
                                </fieldset>
                                {mode === "EXTRACT" && !q.answerInSource && <p className="text-xs font-semibold text-red-600">The document gave no answer. This one was worked out by AI.</p>}
                                {q.explanation && <p className="text-xs text-slate-500">{q.explanation}</p>}
                            </li>
                        ))}
                    </ol>
                    <div className="sticky -bottom-6 -mb-6 flex justify-end gap-2 border-t border-slate-200 bg-white pb-6 pt-3 dark:border-slate-800 dark:bg-slate-900"><Button variant="outline" color="gray" onClick={() => setFound([])}>Start again</Button><Button disabled={chosen.length === 0} onClick={add}>{`Add ${chosen.length} questions`}</Button></div>
                </div>
            )}
            {fromAlmira && <AlmiraPicker only="PDF" title="Choose a PDF from your Almira" onPick={takeAlmiraFile} onClose={() => setFromAlmira(false)} />}
        </Modal>
    );
}
