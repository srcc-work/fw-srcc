"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { LIST, ListCard } from "@/components/ui/ListCard";
import { Modal } from "@/components/ui/Modal";
import { Tabs } from "@/components/workspace/Page";
import { usePagedList } from "@/hooks/usePortalApi";

interface BankQuestion { text: string; options: string[]; correctAnswer: string; difficulty: "EASY" | "MEDIUM" | "HARD" | null; topic: string; explanation: string; points: number; subject: string; from: string; usedIn: number }
const LEVEL = { EASY: "Easy", MEDIUM: "Medium", HARD: "Hard" };
const keyOf = (q: BankQuestion) => `${q.text}|${q.options.join("|")}`;

/** Questions from the teacher's earlier tests, to use again. */
export function QuestionBankModal({ already, onAdd, onClose }: { already: string[]; onAdd: (questions: any[]) => void; onClose: () => void }) {
    const [difficulty, setDifficulty] = useState(""), [subject, setSubject] = useState<string | null>(null);
    const list = usePagedList<{ questions: BankQuestion[]; subjects: string[] }>("/teacher/exams/question-bank", { difficulty, subject }, 10);
    const [chosen, setChosen] = useState<Map<string, BankQuestion>>(new Map()); // kept across pages and filters
    const has = new Set(already.map((t) => t.trim().toLowerCase()));
    const toggle = (q: BankQuestion) => setChosen((c) => { const n = new Map(c), k = keyOf(q); if (n.has(k)) n.delete(k); else n.set(k, q); return n; });
    const add = () => { onAdd([...chosen.values()].map((q) => ({ type: "mcq", text: q.text, options: q.options, correctAnswer: q.correctAnswer, points: q.points, topic: q.topic || undefined, explanation: q.explanation || undefined, difficulty: q.difficulty ?? undefined }))); onClose(); };
    return (
        <Modal opened onClose={onClose} title="Question bank" description="Every multiple-choice question from your earlier tests. Questions with pictures are not listed." size="lg">
            <ListCard list={list} placeholder="Search questions or topics" filtered={!!difficulty || !!subject}
                filters={<><Tabs label="Level" value={difficulty} onChange={setDifficulty} items={[{ value: "", label: "All levels" }, { value: "EASY", label: "Easy" }, { value: "MEDIUM", label: "Medium" }, { value: "HARD", label: "Hard" }]} />{(list.data?.subjects.length ?? 0) > 1 && <Select className="w-48" placeholder="Any subject" clearable data={list.data!.subjects} value={subject} onChange={setSubject} />}</>}
                empty={<EmptyState pose="read" title="No questions yet" description="Questions you save in a test collect here by themselves." />}>
                <ul className={LIST}>
                    {list.data?.questions.map((q) => {
                        const inTest = has.has(q.text.toLowerCase());
                        return (
                            <li key={keyOf(q)}><label className={`flex gap-3 px-4 py-4 sm:px-5 ${inTest ? "opacity-60" : "cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5"}`}>
                                <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[#11224E] dark:accent-[#F87B1B]" disabled={inTest} checked={chosen.has(keyOf(q))} onChange={() => toggle(q)} />
                                <span className="min-w-0 flex-1">
                                    <span className="block whitespace-pre-line break-words text-sm font-semibold">{q.text}</span>
                                    <span className="mt-1 block break-words text-sm text-slate-600 dark:text-slate-300">{q.options.map((o, i) => <span key={i}>{i > 0 && ", "}<span className={o === q.correctAnswer ? "font-bold text-emerald-700 dark:text-emerald-400" : ""}>{o}</span></span>)}</span>
                                    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">{q.difficulty && <Chip tone={q.difficulty === "EASY" ? "success" : q.difficulty === "MEDIUM" ? "warning" : "danger"}>{LEVEL[q.difficulty]}</Chip>}{inTest ? "Already in this test" : [q.subject, q.topic, `from ${q.from}`, q.usedIn > 1 && `used ${q.usedIn} times`].filter(Boolean).join(", ")}</span>
                                </span>
                            </label></li>
                        );
                    })}
                </ul>
            </ListCard>
            <div className="screen-actions mt-6"><Button variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button disabled={chosen.size === 0} onClick={add}>{chosen.size === 0 ? "Add questions" : chosen.size === 1 ? "Add 1 question" : `Add ${chosen.size} questions`}</Button></div>
        </Modal>
    );
}
