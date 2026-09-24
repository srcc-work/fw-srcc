import {
    Pencil1 as IconClipboardList,
    ChevronRight as IconChevronRight,
    StarIcon as IconTrophy,
    ClockThree as IconClock,
    OpenBook as IconBook,
    QuestionMarkCircle as IconList,
    Shield1Check as IconShield,
} from "@tailgrids/icons";
import { ExamItem } from "@/modules/student/StudentContext";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Chip, EXERCISE_ATTEMPT_STATUS_TONE } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";

interface StudentExerciseCardProps {
    exam: ExamItem;
    onTakeExam: (id: string) => void;
    onViewResult: (id: string) => void;
}

const STATUS_LABEL: Record<string, string> = {
    COMPLETED: "Completed",
    MISSED: "Missed",
    SCHEDULED: "Scheduled",
    AVAILABLE: "Not Started",
};

export function StudentExerciseCard({
    exam,
    onTakeExam,
    onViewResult,
}: StudentExerciseCardProps) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const tColors = isDark ? colors.dark : colors;

    const isCompleted = exam.status === "COMPLETED";
    const isMissed = exam.status === "MISSED";
    const isScheduled = exam.status === "SCHEDULED";
    const statusKey = exam.status && STATUS_LABEL[exam.status] ? exam.status : "AVAILABLE";
    const accent = isCompleted ? colors.success : colors.primary;

    return (
        <div
            className="group flex h-full flex-col overflow-hidden rounded-2xl relative"
            style={{ backgroundColor: tColors.surfaceCard, border: `1px solid ${tColors.border}`, boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}
        >
            <div className="absolute inset-x-0 top-0 h-1.5" style={{ backgroundColor: accent }} />

            <div className="flex flex-1 flex-col p-6 pt-7">
                <div className="mb-6 flex items-start justify-between">
                    <div
                        className="flex items-center justify-center rounded-2xl p-3.5 text-white"
                        style={{ backgroundColor: accent }}
                    >
                        {isCompleted ? <IconTrophy size={22} /> : <IconClipboardList size={22} />}
                    </div>
                    <Chip tone={EXERCISE_ATTEMPT_STATUS_TONE[statusKey]}>{STATUS_LABEL[statusKey]}</Chip>
                </div>

                <div className="flex-1">
                    <p className="mb-3 text-xl font-extrabold leading-tight" style={{ color: tColors.textPrimary }}>
                        {exam.title}
                    </p>
                    <div className="mb-4 flex items-center gap-2">
                        <IconBook size={16} color={tColors.textMuted} />
                        <p className="text-sm font-medium" style={{ color: tColors.textMuted }}>
                            {exam.subject
                                ? `${exam.subject} · ${exam.courseTitle || exam.classTitle || "General Practice"}`
                                : exam.courseTitle || exam.classTitle || "General Practice"}
                            {exam.endTime &&
                                ` · Due ${new Date(exam.endTime).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                        </p>
                    </div>
                </div>

                <div
                    className="mt-4 grid grid-cols-2 gap-3 pt-4"
                    style={{ borderTop: `1px solid ${tColors.border}` }}
                >
                    <div className="flex items-center gap-2">
                        <IconList size={16} color={tColors.textMuted} />
                        <p className="text-sm font-medium" style={{ color: tColors.textMuted }}>
                            {exam.questionCount || 0} Qs
                        </p>
                    </div>
                    {exam.durationMinutes ? (
                        <div className="flex items-center gap-2">
                            <IconClock size={16} color={tColors.textMuted} />
                            <p className="text-sm font-medium" style={{ color: tColors.textMuted }}>
                                {exam.durationMinutes} mins
                            </p>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2">
                            <IconShield size={16} color={tColors.textMuted} />
                            <p className="text-sm font-medium" style={{ color: tColors.textMuted }}>
                                Untimed
                            </p>
                        </div>
                    )}
                </div>
            </div>

            <div className="p-6 pt-5" style={{ backgroundColor: tColors.surface, borderTop: `1px solid ${tColors.border}` }}>
                {isCompleted ? (
                    <Button variant="outline" fullWidth onClick={() => onViewResult(exam.id)} className="!justify-between !h-12 !rounded-full">
                        <span className="font-bold">
                            Review Score ({exam.score ?? 0}/{exam.maxScore ?? 100})
                        </span>
                        <IconChevronRight size={18} />
                    </Button>
                ) : isMissed ? (
                    <Button disabled fullWidth className="!h-12 !rounded-full">
                        Closed
                    </Button>
                ) : isScheduled ? (
                    <Button variant="outline" disabled fullWidth className="!h-12 !rounded-full">
                        Opens{" "}
                        {exam.startTime
                            ? new Date(exam.startTime).toLocaleString("en-US", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "numeric",
                                  minute: "2-digit",
                              })
                            : "soon"}
                    </Button>
                ) : (
                    <Button fullWidth onClick={() => onTakeExam(exam.id)} className="!justify-between !h-12 !rounded-full">
                        <span className="font-bold">Take Exam</span>
                        <IconChevronRight size={18} className="opacity-70" />
                    </Button>
                )}
            </div>
        </div>
    );
}
