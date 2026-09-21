"use client";

interface SubjectStat {
    subject: string;
    attempts: number;
    accuracy: number;
}

function accuracyTone(accuracy: number) {
    if (accuracy >= 75) return "bg-emerald-500";
    if (accuracy >= 50) return "bg-[#F87B1B]";
    return "bg-rose-500";
}

export function SubjectAccuracyList({ subjects }: { subjects: SubjectStat[] }) {
    return (
        <div className="flex flex-col gap-3.5">
            {subjects.map((s) => (
                <div key={s.subject}>
                    <div className="flex items-center justify-between text-sm mb-1.5">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{s.subject}</span>
                        <span className="text-slate-500">{s.accuracy}% · {s.attempts} attempt{s.attempts === 1 ? "" : "s"}</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div className={`h-full rounded-full ${accuracyTone(s.accuracy)}`} style={{ width: `${Math.min(100, s.accuracy)}%` }} />
                    </div>
                </div>
            ))}
        </div>
    );
}
