"use client";

import Link from "next/link";
import { usePathname, useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
    IconArrowLeft,
    IconBookmark,
    IconCircleCheck,
    IconClock,
    IconHelpCircle,
    IconLoader2,
    IconPlayerPause,
    IconSend,
    IconSparkles,
    IconTrophy,
    IconLayoutDashboard,
    IconBook,
    IconPlayerPlay,
    IconCalendarEvent,
    IconUser,
    IconLogout,
    IconSchool,
    IconAlertTriangle,
} from "@tabler/icons-react";

const ArrowLeft = (p: any) => <IconArrowLeft {...p} />;
const Bookmark = (p: any) => <IconBookmark {...p} />;
const CheckCircle2 = (p: any) => <IconCircleCheck {...p} />;
const Clock = (p: any) => <IconClock {...p} />;
const HelpCircle = (p: any) => <IconHelpCircle {...p} />;
const Loader2 = (p: any) => <IconLoader2 {...p} />;
const Pause = (p: any) => <IconPlayerPause {...p} />;
const Send = (p: any) => <IconSend {...p} />;
const Sparkles = (p: any) => <IconSparkles {...p} />;
const Trophy = (p: any) => <IconTrophy {...p} />;
const LayoutDashboard = (p: any) => <IconLayoutDashboard {...p} />;
const BookOpen = (p: any) => <IconBook {...p} />;
const Play = (p: any) => <IconPlayerPlay {...p} />;
const CalendarDays = (p: any) => <IconCalendarEvent {...p} />;
const User = (p: any) => <IconUser {...p} />;
const LogOut = (p: any) => <IconLogout {...p} />;
const GraduationCap = (p: any) => <IconSchool {...p} />;
const AlertTriangle = (p: any) => <IconAlertTriangle {...p} />;
import { apiFetch, getLoginUrl, supabase } from "@/lib/portal";

type Question = {
    qId?: number | string;
    id?: number | string;
    text?: string;
    question?: string;
    prompt?: string;
    options?: string[];
    type?: string;
};

type Exam = {
    id: string;
    title: string;
    classTitle?: string;
    scheduledFor?: string;
    maxScore: number;
    questions: Question[];
    submission?: {
        id: string;
        score: number;
        status: string;
        startedAt?: number;
        strikes?: number;
    } | null;
};

type SavedAnswer = {
    qId: number;
    answer: string;
};

function getQuestionId(question: Question, index: number) {
    const rawId = question.qId ?? question.id ?? index + 1;
    const numeric = Number(rawId);
    return Number.isFinite(numeric) ? numeric : index + 1;
}

function getQuestionText(question: Question, index: number) {
    return (
        question.question ||
        question.text ||
        question.prompt ||
        `Question ${index + 1}`
    );
}

function getErrorMessage(error: unknown, fallback: string) {
    return error instanceof Error ? error.message : fallback;
}

type PortalUser = {
    email?: string;
    user_metadata?: {
        full_name?: string;
        role?: string;
    };
};

function PortalButton({
    href,
    icon: Icon,
    label,
    active,
}: {
    href: string;
    icon: any;
    label: string;
    active: boolean;
}) {
    return (
        <Link
            href={href}
            className={`flex h-12 items-center gap-4 rounded-xl px-5 text-sm font-bold transition-all ${
                active
                    ? "bg-sky-600 text-white shadow-lg shadow-sky-200 dark:shadow-none"
                    : "text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
            }`}
        >
            <Icon size={18} />
            <span>{label}</span>
        </Link>
    );
}

function Shell({
    children,
    user,
    onLogout,
}: {
    children: ReactNode;
    user?: PortalUser;
    onLogout: () => void;
}) {
    const pathname = usePathname();
    const nav = [
        { href: "/", icon: LayoutDashboard, label: "Dashboard" },
        { href: "/exercises", icon: BookOpen, label: "Exercises" },
        { href: "/recordings", icon: Play, label: "Vault" },
        { href: "/schedule", icon: CalendarDays, label: "Schedule" },
        { href: "/profile", icon: User, label: "Profile" },
    ];

    return (
        <div className="min-h-screen bg-[#f8fafc] dark:bg-slate-950 text-slate-950 dark:text-slate-100 flex w-full">
            <aside className="fixed inset-y-0 left-0 hidden w-72 border-r border-slate-100 dark:border-slate-900 bg-white dark:bg-slate-900/50 p-6 lg:block backdrop-blur-xl z-30">
                <div className="mb-10 flex items-center gap-3 text-xl font-black text-sky-600">
                    <div className="p-2 bg-sky-600 rounded-xl text-white">
                        <GraduationCap size={24} />
                    </div>
                    GlobalTutor
                </div>
                <nav className="space-y-2">
                    {nav.map((item) => (
                        <PortalButton
                            key={item.href}
                            {...item}
                            active={item.href === "/exercises"}
                        />
                    ))}
                </nav>
                <div className="absolute bottom-6 left-6 right-6 p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-9 h-9 rounded-full bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400 flex items-center justify-center font-black text-sm">
                            {(user?.user_metadata?.full_name || "S")[0]}
                        </div>
                        <div className="min-w-0">
                            <p className="font-black truncate text-sm">
                                {user?.user_metadata?.full_name || "Student"}
                            </p>
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                Learner
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onLogout}
                        className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 font-bold text-xs text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800 transition-all"
                    >
                        <LogOut size={14} /> Sign Out
                    </button>
                </div>
            </aside>

            <main className="flex-1 lg:pl-72 flex flex-col min-h-screen w-full">
                <div className="p-6 lg:p-10 w-full mx-auto max-w-7xl flex-1">
                    {children}
                </div>
            </main>
        </div>
    );
}

export function ExerciseAttempt() {
    const params = useParams<{ examId: string }>();
    const router = useRouter();
    const [token, setToken] = useState<string | null>(null);
    const [user, setUser] = useState<PortalUser | undefined>();
    const [exam, setExam] = useState<Exam | null>(null);
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeIndex, setActiveIndex] = useState(0);
    const [timeLeft, setTimeLeft] = useState<number | null>(null);
    const [strikes, setStrikes] = useState(0);
    const [warningMessage, setWarningMessage] = useState("");
    const maxStrikes = 3;

    useEffect(() => {
        let cancelled = false;

        async function load() {
            setLoading(true);
            setError(null);
            try {
                const { data } = await supabase.getSession();
                const accessToken = data.session?.access_token;
                if (!accessToken) {
                    setToken(null);
                    return;
                }

                setToken(accessToken);
                setUser(data.session?.user as any);

                const startRes = await apiFetch(
                    `/student/exams/${params.examId}/start`,
                    accessToken,
                    { method: "POST" },
                );
                if (!startRes.success) {
                    throw new Error(
                        startRes.error || "Failed to start exam session.",
                    );
                }

                const payload = await apiFetch(
                    `/exams/${params.examId}`,
                    accessToken,
                );
                if (!cancelled) {
                    setExam(payload.exam);
                    const existingAnswers: SavedAnswer[] =
                        payload.exam?.submission?.answers || [];
                    setAnswers(
                        Object.fromEntries(
                            existingAnswers.map((answer) => [
                                answer.qId,
                                answer.answer,
                            ]),
                        ),
                    );

                    if (payload.exam?.submission) {
                        setStrikes(payload.exam.submission.strikes || 0);
                        if (
                            payload.exam.durationMinutes &&
                            payload.exam.submission.startedAt
                        ) {
                            const elapsedSeconds = Math.floor(
                                (Date.now() -
                                    payload.exam.submission.startedAt) /
                                    1000,
                            );
                            const remainingSeconds =
                                payload.exam.durationMinutes * 60 -
                                Math.max(0, elapsedSeconds);
                            setTimeLeft(Math.max(0, remainingSeconds));
                        }
                    }
                }
            } catch (err: unknown) {
                if (!cancelled)
                    setError(
                        getErrorMessage(err, "Unable to load this exercise."),
                    );
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        load();
        return () => {
            cancelled = true;
        };
    }, [params.examId]);

    const questions = useMemo(() => exam?.questions ?? [], [exam?.questions]);
    const answeredCount = useMemo(() => {
        return questions.filter((question, index) =>
            answers[getQuestionId(question, index)]?.trim(),
        ).length;
    }, [answers, questions]);

    async function submit() {
        if (!token || !exam) return;
        setSubmitting(true);
        setError(null);
        try {
            const payload = {
                answers: questions.map((question, index) => {
                    const qId = getQuestionId(question, index);
                    return { qId, answer: answers[qId] || "" };
                }),
            };
            const result = await apiFetch(
                `/student/exams/${exam.id}/submit`,
                token,
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                },
            );
            router.push(
                `/results/${result.submissionId || exam.submission?.id}`,
            );
        } catch (err: unknown) {
            setError(getErrorMessage(err, "Unable to submit your answers."));
        } finally {
            setSubmitting(false);
        }
    }

    useEffect(() => {
        if (
            !exam ||
            exam.submission?.status === "SUBMITTED" ||
            exam.submission?.status === "COMPLETED" ||
            submitting ||
            timeLeft === null
        )
            return;
        const interval = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev && prev <= 1) {
                    clearInterval(interval);
                    submit();
                    return 0;
                }
                return prev ? prev - 1 : 0;
            });
        }, 1000);
        return () => clearInterval(interval);
    }, [exam, submitting, timeLeft]);

    useEffect(() => {
        if (
            !exam ||
            exam.submission?.status === "SUBMITTED" ||
            exam.submission?.status === "COMPLETED" ||
            submitting ||
            !token
        )
            return;

        const recordStrike = async (reason: string, eventType: string) => {
            await apiFetch("/student/exams/cheat-log", token, {
                method: "POST",
                body: JSON.stringify({
                    examId: exam.id,
                    eventType,
                    details: reason,
                }),
            }).catch(console.error);

            setStrikes((prev) => {
                const next = prev + 1;
                setWarningMessage(
                    `WARNING: ${reason}. This is strike ${next} of ${maxStrikes}.`,
                );
                if (next >= maxStrikes) {
                    submit();
                }
                return next;
            });
        };

        const handleVisibilityChange = () => {
            if (document.hidden)
                recordStrike(
                    "Tab switching or minimizing is not allowed",
                    "TAB_SWITCH",
                );
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () =>
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange,
            );
    }, [exam, submitting, token]);

    const logout = async () => {
        await supabase.signOut();
        window.location.href = `${getLoginUrl()}/?logout=true`;
    };

    if (loading) {
        return (
            <Shell user={user} onLogout={logout}>
                <main className="grid flex-1 place-items-center h-64">
                    <Loader2 className="h-10 w-10 animate-spin text-sky-600" />
                </main>
            </Shell>
        );
    }

    if (!token) {
        return (
            <Shell user={user} onLogout={logout}>
                <main className="grid flex-1 place-items-center py-20">
                    <div className="max-w-md rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center shadow-xl">
                        <h1 className="text-2xl font-black">
                            Sign in to continue
                        </h1>
                        <p className="mt-4 text-slate-500 font-medium leading-relaxed">
                            Your exercise attempts sync to your GlobalTutor
                            profile for mastery tracking.
                        </p>
                        <Link
                            href={getLoginUrl()}
                            className="mt-8 inline-flex rounded-xl bg-sky-600 px-8 py-3.5 font-black text-white hover:scale-105 transition-all shadow-lg shadow-sky-100 dark:shadow-none"
                        >
                            Open login
                        </Link>
                    </div>
                </main>
            </Shell>
        );
    }

    if (error || !exam) {
        return (
            <Shell user={user} onLogout={logout}>
                <main className="grid flex-1 place-items-center py-20">
                    <div className="max-w-md rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 shadow-xl">
                        <h1 className="text-2xl font-black">
                            Exercise unavailable
                        </h1>
                        <p className="mt-4 text-slate-500 font-medium leading-relaxed">
                            {error ||
                                "We could not find this exercise. It may have been moved or deleted."}
                        </p>
                        <Link
                            href="/exercises"
                            className="mt-8 inline-flex rounded-xl bg-sky-600 px-8 py-3.5 font-black text-white hover:scale-105 transition-all shadow-lg shadow-sky-100 dark:shadow-none"
                        >
                            Back to exercises
                        </Link>
                    </div>
                </main>
            </Shell>
        );
    }

    const isCompleted =
        exam.submission?.status === "SUBMITTED" ||
        exam.submission?.status === "COMPLETED";

    if (isCompleted) {
        return (
            <Shell user={user} onLogout={logout}>
                <main className="grid flex-1 place-items-center py-20">
                    <div className="max-w-md rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center shadow-xl">
                        <div className="mx-auto h-16 w-16 bg-emerald-50 dark:bg-emerald-900/20 rounded-2xl flex items-center justify-center text-emerald-600 mb-6">
                            <CheckCircle2 className="h-8 w-8" />
                        </div>
                        <h1 className="text-2xl font-black">
                            Already submitted
                        </h1>
                        <p className="mt-4 text-slate-500 font-medium leading-relaxed">
                            You can review your answers and feedback from the
                            results page.
                        </p>
                        <Link
                            href={`/results/${exam.submission?.id || ""}`}
                            className="mt-8 inline-flex rounded-xl bg-sky-600 px-8 py-3.5 font-black text-white hover:scale-105 transition-all shadow-lg shadow-sky-100 dark:shadow-none"
                        >
                            Review results
                        </Link>
                    </div>
                </main>
            </Shell>
        );
    }

    const activeQuestion = questions[activeIndex];
    const activeQuestionId = activeQuestion
        ? getQuestionId(activeQuestion, activeIndex)
        : 1;
    const progressPercent = questions.length
        ? Math.round((answeredCount / questions.length) * 100)
        : 0;

    return (
        <Shell user={user} onLogout={logout}>
            <header className="rounded-[var(--card-radius)] border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-8 py-7 shadow-sm">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                        <Link
                            href="/exercises"
                            className="mb-3 inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-sky-600"
                        >
                            <ArrowLeft size={14} /> Exercises
                        </Link>
                        <h1 className="text-3xl font-black text-slate-900 dark:text-slate-100">
                            {exam.title}
                        </h1>
                        <p className="mt-1 text-base text-slate-500 font-medium">
                            {questions.length} Questions •{" "}
                            {exam.classTitle || "Practice set"}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-3">
                        <span
                            className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 font-bold ${timeLeft !== null && timeLeft < 300 ? "bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400 animate-pulse" : "bg-sky-50 dark:bg-sky-900/20 text-sky-700 dark:text-sky-400"}`}
                        >
                            <Clock size={18} />{" "}
                            {timeLeft !== null
                                ? `${Math.floor(timeLeft / 60)
                                      .toString()
                                      .padStart(
                                          2,
                                          "0",
                                      )}:${(timeLeft % 60).toString().padStart(2, "0")}`
                                : "Untimed"}
                        </span>
                        <span className="inline-flex rounded-xl bg-slate-50 dark:bg-slate-800 px-5 py-3 font-bold text-slate-600 dark:text-slate-300">
                            Q {activeIndex + 1}/{questions.length || 1}
                        </span>
                        <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition-all">
                            <Pause size={18} /> Pause
                        </button>
                    </div>
                </div>
            </header>

            <div className="mt-8 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                    className="h-full rounded-full bg-sky-600 transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                />
            </div>

            {warningMessage && (
                <div className="mt-6 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-600 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400">
                    <AlertTriangle size={20} className="shrink-0" />
                    <p className="font-bold text-sm">{warningMessage}</p>
                </div>
            )}

            <div className="mt-8 grid gap-8 xl:grid-cols-[1fr_360px]">
                <section className="rounded-[var(--card-radius)] border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 lg:p-10 shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 bg-sky-600 h-full opacity-50" />
                    {activeQuestion ? (
                        <>
                            <div className="mb-6 flex items-center gap-3 text-slate-400 font-bold text-[10px] uppercase tracking-widest">
                                <Bookmark size={14} />
                                <span>
                                    {exam.classTitle || "Practice"} • Question{" "}
                                    {activeIndex + 1}
                                </span>
                            </div>
                            <h2 className="text-2xl font-black text-slate-900 dark:text-slate-100 leading-snug">
                                {getQuestionText(activeQuestion, activeIndex)}
                            </h2>
                            <div className="mt-10 space-y-4">
                                {activeQuestion.options?.length ? (
                                    activeQuestion.options.map((option) => (
                                        <button
                                            key={option}
                                            onClick={() =>
                                                setAnswers((current) => ({
                                                    ...current,
                                                    [activeQuestionId]: option,
                                                }))
                                            }
                                            className={`w-full rounded-2xl border p-6 text-left text-lg font-bold transition-all active:scale-[0.99] ${
                                                answers[activeQuestionId] ===
                                                option
                                                    ? "border-sky-600 bg-sky-50/50 dark:bg-sky-900/10 text-sky-700 dark:text-sky-400"
                                                    : "border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/30 hover:border-sky-200 dark:hover:border-sky-800"
                                            }`}
                                        >
                                            {option}
                                        </button>
                                    ))
                                ) : (
                                    <textarea
                                        value={answers[activeQuestionId] || ""}
                                        onChange={(event) =>
                                            setAnswers((current) => ({
                                                ...current,
                                                [activeQuestionId]:
                                                    event.target.value,
                                            }))
                                        }
                                        placeholder="Type your detailed answer here..."
                                        className="min-h-48 w-full resize-none rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/30 p-6 text-lg font-bold outline-none transition-all focus:border-sky-500/50"
                                    />
                                )}
                            </div>
                            <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
                                <div className="flex gap-3">
                                    <button className="inline-flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800 px-5 py-3 font-bold text-slate-500 dark:text-slate-400 hover:text-sky-600 transition-all">
                                        <Bookmark size={18} /> Flag
                                    </button>
                                    <button className="inline-flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-800 px-5 py-3 font-bold text-slate-500 dark:text-slate-400 hover:text-sky-600 transition-all">
                                        <HelpCircle size={18} /> Hint
                                    </button>
                                </div>
                                <div className="flex gap-3">
                                    <button
                                        onClick={() =>
                                            setActiveIndex((index) =>
                                                Math.max(0, index - 1),
                                            )
                                        }
                                        disabled={activeIndex === 0}
                                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-7 py-3 font-black text-slate-600 dark:text-slate-300 disabled:opacity-30 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all active:scale-95"
                                    >
                                        Prev
                                    </button>
                                    <button
                                        onClick={() =>
                                            setActiveIndex((index) =>
                                                Math.min(
                                                    questions.length - 1,
                                                    index + 1,
                                                ),
                                            )
                                        }
                                        disabled={
                                            activeIndex >= questions.length - 1
                                        }
                                        className="rounded-xl bg-sky-600 px-7 py-3 font-black text-white disabled:opacity-30 hover:scale-105 transition-all shadow-lg shadow-sky-100 dark:shadow-none active:scale-95"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="py-24 text-center text-slate-400 font-medium italic">
                            No questions available.
                        </div>
                    )}
                </section>

                <aside className="space-y-6">
                    <section className="rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm">
                        <h2 className="text-lg font-black mb-6">
                            Question Map
                        </h2>
                        <div className="grid grid-cols-5 gap-2.5">
                            {questions.map((question, index) => {
                                const qId = getQuestionId(question, index);
                                const isAnswered = answers[qId]?.trim();
                                return (
                                    <button
                                        key={qId}
                                        onClick={() => setActiveIndex(index)}
                                        className={`aspect-square rounded-xl border-2 text-xs font-black transition-all ${
                                            activeIndex === index
                                                ? "border-sky-600 bg-sky-600 text-white"
                                                : isAnswered
                                                  ? "border-sky-100 bg-sky-50 dark:border-sky-900/30 dark:bg-sky-900/10 text-sky-600"
                                                  : "border-slate-50 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-800/30 text-slate-400"
                                        }`}
                                    >
                                        {index + 1}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="mt-6 flex gap-4 text-[10px] font-black uppercase tracking-widest text-slate-400">
                            <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-sky-500" />{" "}
                                {answeredCount} Answered
                            </span>
                            <span className="flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-slate-200" />{" "}
                                {Math.max(0, questions.length - answeredCount)}{" "}
                                Remaining
                            </span>
                        </div>
                    </section>

                    <section className="rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm">
                        <h2 className="text-lg font-black mb-4">Test Rules</h2>
                        <ul className="list-disc space-y-3 pl-5 text-sm text-slate-500 font-medium">
                            <li>One answer per question.</li>
                            <li>Skip and return any time.</li>
                            <li>Auto-saves progress.</li>
                        </ul>
                        <button
                            onClick={submit}
                            disabled={submitting || !questions.length}
                            className="mt-8 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-white p-4 font-black text-white dark:text-slate-900 disabled:opacity-30 hover:scale-[1.02] transition-all active:scale-[0.98]"
                        >
                            {submitting ? (
                                <Loader2 size={20} className="animate-spin" />
                            ) : (
                                <Send size={20} />
                            )}
                            Submit Attempt
                        </button>
                        {error ? (
                            <p className="mt-4 text-center text-xs font-bold text-red-500">
                                {error}
                            </p>
                        ) : null}
                    </section>

                    <section className="rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 shadow-sm bg-gradient-to-br from-white to-sky-50/30 dark:from-slate-900 dark:to-sky-900/5">
                        <h2 className="text-lg font-black mb-3">Rewards</h2>
                        <p className="text-sm text-slate-500 font-medium leading-relaxed">
                            Complete this attempt to earn experience points and
                            maintain your streak.
                        </p>
                        <div className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-50 dark:bg-sky-900/20 p-4 font-black text-sky-600 dark:text-sky-400">
                            <Trophy size={20} />
                            +10 XP
                        </div>
                    </section>
                </aside>
            </div>
        </Shell>
    );
}
