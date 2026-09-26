"use client";
import type { ExamItem } from "@/modules/student/StudentContext";
import { Chip, EXERCISE_ATTEMPT_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";

const STATUS_LABEL: Record<string, string> = {
    COMPLETED: "Completed",
    MISSED: "Missed",
    SCHEDULED: "Scheduled",
    AVAILABLE: "Not started",
};

interface ExerciseRowProps {
    exam: ExamItem;
    onTakeExam: (id: string) => void;
    onViewResult: (id: string) => void;
}

/** One exercise as a single ruled worklist row: what it is on the left, its
 * size/deadline in the middle, the one action that applies on the right. */
export function ExerciseRow({ exam, onTakeExam, onViewResult }: ExerciseRowProps) {
    const statusKey = exam.status && STATUS_LABEL[exam.status] ? exam.status : "AVAILABLE";
    const context = [exam.subject, exam.courseTitle || exam.classTitle].filter(Boolean).join(" · ") || "General practice";
    const facts = [
        `${exam.questionCount || 0} questions`,
        exam.durationMinutes ? `${exam.durationMinutes} min` : "untimed",
        exam.endTime ? `due ${new Date(exam.endTime).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : null,
    ]
        .filter(Boolean)
        .join(" · ");

    return (
        <li
            id={`exam-${exam.id}`}
            className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto_11rem] md:items-center"
        >
            <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{exam.title}</p>
                <p className="mt-0.5 text-xs text-slate-500 truncate">{context}</p>
            </div>

            <div className="flex items-center gap-3 md:justify-end">
                <span className="text-xs text-slate-500">{facts}</span>
                <Chip tone={EXERCISE_ATTEMPT_STATUS_TONE[statusKey]}>{STATUS_LABEL[statusKey]}</Chip>
            </div>

            <div className="md:justify-self-end w-full">
                {statusKey === "COMPLETED" ? (
                    <Button variant="outline" size="sm" fullWidth onClick={() => onViewResult(exam.id)}>
                        Review {exam.score ?? 0}/{exam.maxScore ?? 100}
                    </Button>
                ) : statusKey === "MISSED" ? (
                    <Button size="sm" fullWidth disabled>
                        Closed
                    </Button>
                ) : statusKey === "SCHEDULED" ? (
                    <Button variant="outline" size="sm" fullWidth disabled>
                        Opens{" "}
                        {exam.startTime
                            ? new Date(exam.startTime).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
                            : "soon"}
                    </Button>
                ) : (
                    <Button size="sm" fullWidth onClick={() => onTakeExam(exam.id)}>
                        Take exam
                    </Button>
                )}
            </div>
        </li>
    );
}
