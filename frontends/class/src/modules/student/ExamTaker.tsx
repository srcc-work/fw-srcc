"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import NextImage from "next/image";

// Works in any portal that has the public/logo.png - same `@public/*` alias
// GlobalNavbar.tsx uses (NOT components/layout/TopNav.tsx's `@/../../public`,
// which resolves one directory too high and silently fails).
let LogoSrc: string | null = null;
try {
    const logoModule = require("@public/logo.png");
    LogoSrc = logoModule?.default ?? logoModule ?? null;
} catch {
    LogoSrc = null;
}
import {
    ClockThree as IconClock,
    InfoTriangle as IconAlertTriangle,
    CheckCircle1 as IconCircleCheck,
    ChevronRight as IconChevronRight,
    ChevronLeft as IconChevronLeft,
    Shield1Check as IconShieldCheck,
    Check as IconCheck,
} from "@tailgrids/icons";
import { useNotifications } from "@/lib/toast";
import ExamResultViewer from "./ExamResultViewer";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useStudent } from "./StudentContext";
const Clock = (p: any) => <IconClock {...p} />;
const AlertTriangle = (p: any) => <IconAlertTriangle {...p} />;
const CheckCircle = (p: any) => <IconCircleCheck {...p} />;
const ChevronRight = (p: any) => <IconChevronRight {...p} />;
const ChevronLeft = (p: any) => <IconChevronLeft {...p} />;
const ShieldAlert = (p: any) => <IconShieldCheck {...p} />;
import { apiFetch } from "@/lib/portal";

export default function ExamTaker({
    examId,
    session,
    isReview,
    onExit,
}: {
    examId: string;
    session: any;
    isReview?: boolean;
    onExit: () => void;
}) {
    const notifications = useNotifications();
    const { refreshData } = useStudent();
    const [exam, setExam] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [timeLeft, setTimeLeft] = useState<number>(0);
    const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
    const [strikes, setStrikes] = useState(0);
    const [warningMessage, setWarningMessage] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submittedResult, setSubmittedResult] = useState<any>(null);
    const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
    // Fullscreen (and, on browsers that support it, the Wake Lock API used
    // below) can only be requested from within a real user-gesture call
    // stack - a router navigation onto this page does not count as one, so
    // firing requestFullscreen() straight from a mount effect silently fails
    // (NotAllowedError, swallowed by the .catch below). That silent failure
    // was the actual root cause of two symptoms that looked unrelated: the
    // exam never actually going fullscreen, AND the OS screensaver/display
    // timeout kicking in mid-exam (nothing was holding fullscreen or a wake
    // lock to prevent it). Gating behind an explicit "Begin Exam" click gives
    // both APIs a real gesture to anchor to.
    const [started, setStarted] = useState(false);
    // requestFullscreen() needs a real user gesture - the automatic
    // re-request in handleFullscreenChange below has no gesture to anchor
    // to and silently fails almost every time, so the warning banner needs
    // its own button the student can actually click to get back in.
    const [fullscreenLost, setFullscreenLost] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const wakeLockRef = useRef<any>(null);
    // Refs mirror strikes/ended state synchronously - recordStrike is called
    // from raw DOM event listeners (fullscreenchange, blur, ...) where a React
    // state closure could still read a stale "not ended yet" value for one
    // more tick after handleSubmit has already started tearing things down.
    const strikesRef = useRef(0);
    const endedRef = useRef(false);
    const expiresAtRef = useRef<number | null>(null);
    const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const maxStrikes = 3;

    useEffect(() => {
        loadExam();
    }, [examId]);

    // Every non-IN_PROGRESS status (SUBMITTED / COMPLETED / TERMINATED) means
    // the attempt is over - checked the same way the backend checks it.
    function isTerminal(status: string | undefined) {
        return !!status && status !== "IN_PROGRESS";
    }

    async function loadExam() {
        setLoading(true);

        // Opening an already-graded exercise (came from "View result") has
        // nothing to start - POST /start is only for creating/resuming an
        // IN_PROGRESS attempt. Go straight to the exam+submission read. Falls
        // through to the normal start flow below if it turns out not to
        // actually be terminal (e.g. a stale list).
        if (isReview) {
            const reviewRes = await apiFetch(`/exams/${examId}`, session.access_token);
            if (reviewRes.success && isTerminal(reviewRes.exam.submission?.status)) {
                endedRef.current = true;
                setExam(reviewRes.exam);
                setSubmittedResult(reviewRes.exam.submission);
                setLoading(false);
                return;
            }
        }

        // First, start or resume the exam session securely on the backend
        const startRes = await apiFetch(
            `/student/exams/${examId}/start`,
            session.access_token,
            { method: "POST" },
        );
        if (!startRes.success) {
            notifications.show({ title: "Error", message: "Error starting exam: " + startRes.error, color: "red" });
            onExit();
            return;
        }

        const { submission } = startRes;

        // Then load the exam questions
        const res = await apiFetch(`/exams/${examId}`, session.access_token);
        if (res.success) {
            const submissionInfo = res.exam.submission || submission;
            const isCompleted = isTerminal(submissionInfo?.status);
            setExam(res.exam);
            if (isCompleted) {
                endedRef.current = true;
                setSubmittedResult(
                    res.exam.submission || {
                        status: submission.status,
                        score: submission.score,
                        maxScore: res.exam.maxScore,
                        feedback: "Submitted.",
                    },
                );
            } else {
                strikesRef.current = submissionInfo?.strikes || 0;
                setStrikes(strikesRef.current);

                // Server-computed absolute deadline (startedAt + duration,
                // capped by the exam's hard endTime) - not recomputed from a
                // client-supplied "now", since the backend enforces against
                // this same stored value regardless of what the timer shows.
                const expiresAt = submissionInfo?.expiresAt
                    ?? (submission.startedAt + (res.exam.durationMinutes || 60) * 60000);
                expiresAtRef.current = expiresAt;
                setTimeLeft(Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)));
            }
        } else {
            notifications.show({ title: "Error", message: "Error loading exam: " + res.error, color: "red" });
            onExit();
        }
        setLoading(false);
    }

    // Incremental answer save, debounced - gives the server-side auto-submit
    // (on timeout) or auto-terminate (on 3rd strike) something close to the
    // student's real final answers to grade instead of an empty sheet, since
    // neither of those paths has a chance to receive a final client submit.
    useEffect(() => {
        if (!exam || submittedResult || Object.keys(answers).length === 0) return;
        if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = setTimeout(() => {
            const answersPayload = Object.entries(answers).map(([qId, answer]) => ({ qId: Number(qId), answer }));
            apiFetch(`/student/exams/${examId}/progress`, session.access_token, {
                method: "POST",
                body: JSON.stringify({ answers: answersPayload }),
            }).catch(() => {});
        }, 1200);
        return () => {
            if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [answers, exam, submittedResult]);

    const recordStrike = useCallback(async (reason: string, eventType: string) => {
        if (endedRef.current) return;

        // Log to backend immediately - the server, not this client, decides
        // whether this pushes the attempt over the strike limit.
        const res = await apiFetch("/student/exams/cheat-log", session.access_token, {
            method: "POST",
            body: JSON.stringify({ examId, eventType, details: reason }),
        }).catch(() => null);

        if (endedRef.current) return; // ended by something else while awaiting

        const nextStrikes = strikesRef.current + 1;
        strikesRef.current = nextStrikes;
        setStrikes(nextStrikes);
        setWarningMessage(`WARNING: ${reason}. This is strike ${nextStrikes} of ${maxStrikes}.`);

        if (res?.terminated) {
            endedRef.current = true;
            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            setSubmittedResult(
                res.submission || {
                    status: "TERMINATED",
                    score: 0,
                    feedback: "Terminated: exceeded the integrity strike limit.",
                },
            );
            refreshData();
        }
    }, [examId, session]);

    // Timer Effect - ticks the display down, but the actual cutoff is
    // whatever the server stamped as expiresAt; even if this client-side
    // timer were paused/tampered with, the next server request (progress
    // save, submit, or just reloading the page) re-derives status from that
    // stored deadline independently.
    useEffect(() => {
        if (!exam || submittedResult || isSubmitting) return;
        const interval = setInterval(() => {
            if (expiresAtRef.current && Date.now() >= expiresAtRef.current) {
                clearInterval(interval);
                handleSubmit();
                return;
            }
            setTimeLeft((prev) => Math.max(0, prev - 1));
        }, 1000);
        return () => clearInterval(interval);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [exam, submittedResult, isSubmitting]);

    async function acquireWakeLock() {
        try {
            if ("wakeLock" in navigator) {
                wakeLockRef.current = await (navigator as any).wakeLock.request("screen");
            }
        } catch {
            // Not fatal - fullscreen already discourages the screensaver on
            // most browsers/OSes; the wake lock is a second layer, not the
            // only one.
        }
    }

    // Must be invoked directly as a click handler (not chained through
    // another async call) so requestFullscreen() runs while the user gesture
    // from the click is still "live" on the call stack.
    const beginExam = useCallback(() => {
        // Fullscreen the whole document, not just containerRef -- the
        // Fullscreen API only paints the fullscreen element's own subtree,
        // and Mantine's Modal/Notifications portal into document.body by
        // default. Fullscreening a sub-container made every such overlay
        // (the Submit-exam confirm dialog included) render invisible and
        // unclickable until fullscreen was exited -- looked like "submit
        // doesn't work in fullscreen" but the click was landing on a modal
        // nobody could see.
        document.documentElement.requestFullscreen().catch(() => {
            setWarningMessage("Please allow fullscreen mode to begin this exam.");
        });
        acquireWakeLock();
        setStarted(true);
    }, []);

    // A wake lock is released automatically whenever the tab goes hidden
    // (spec behavior, not a bug) - re-acquire it when the student comes back,
    // since a real return-from-tab-switch already earns its own strike above
    // and shouldn't ALSO leave the screen free to sleep for the rest of the
    // exam.
    useEffect(() => {
        if (!started || submittedResult) return;
        const reacquire = () => {
            if (document.visibilityState === "visible") acquireWakeLock();
        };
        document.addEventListener("visibilitychange", reacquire);
        return () => {
            document.removeEventListener("visibilitychange", reacquire);
            wakeLockRef.current?.release().catch(() => {});
            wakeLockRef.current = null;
        };
    }, [started, submittedResult]);

    // Anti-Cheat Effects
    useEffect(() => {
        if (!exam || !started || submittedResult || isSubmitting) return;

        const handleVisibilityChange = () => {
            if (document.hidden)
                recordStrike(
                    "Tab switching or minimizing is not allowed",
                    "TAB_SWITCH",
                );
        };

        const handleBlur = () => recordStrike("Window lost focus", "BLUR");
        const handleContextMenu = (e: MouseEvent) => {
            e.preventDefault();
        };
        const handleCopyPaste = (e: ClipboardEvent) => {
            e.preventDefault();
            recordStrike("Clipboard operations are not allowed", "COPY_PASTE");
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (
                (e.ctrlKey || e.metaKey) &&
                (e.key === "c" ||
                    e.key === "v" ||
                    e.key === "p" ||
                    e.key === "x")
            ) {
                e.preventDefault();
                recordStrike(
                    "Keyboard shortcuts are not allowed",
                    "KEYBOARD_SHORTCUT",
                );
            }
            const key = e.key.toLowerCase();
            const opensDevtools =
                key === "f12" ||
                ((e.ctrlKey || e.metaKey) && e.shiftKey && ["i", "j", "c"].includes(key));
            if (opensDevtools) {
                e.preventDefault();
                recordStrike("Developer tools shortcut is not allowed", "DEVTOOLS_SHORTCUT");
            }
        };
        const handleFullscreenChange = () => {
            if (!document.fullscreenElement && !endedRef.current) {
                recordStrike("Exited fullscreen mode", "FULLSCREEN_EXIT");
                setFullscreenLost(true);
            } else if (document.fullscreenElement) {
                setFullscreenLost(false);
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("blur", handleBlur);
        document.addEventListener("contextmenu", handleContextMenu);
        document.addEventListener("copy", handleCopyPaste);
        document.addEventListener("paste", handleCopyPaste);
        document.addEventListener("keydown", handleKeyDown);
        document.addEventListener("fullscreenchange", handleFullscreenChange);

        // Fullscreen itself was already requested by beginExam(), from
        // directly inside the "Begin Exam" click handler - requesting it
        // again here (a plain mount effect, no user gesture on the stack)
        // would just silently fail a second time.

        // Heuristic devtools detection: a persistently docked devtools panel
        // (undocked window/tab excluded) widens the gap between the outer
        // browser frame and the inner viewport well past normal chrome
        // overhead. Not foolproof (no client-side check can be), but catches
        // the common case and, combined with the keyboard-shortcut block
        // above, covers the two most likely ways a student opens it.
        let devtoolsFlagged = false;
        const devtoolsCheck = setInterval(() => {
            const widthGap = window.outerWidth - window.innerWidth;
            const heightGap = window.outerHeight - window.innerHeight;
            const likelyOpen = widthGap > 180 || heightGap > 180;
            if (likelyOpen && !devtoolsFlagged) {
                devtoolsFlagged = true;
                recordStrike("Developer tools panel detected", "DEVTOOLS_DETECTED");
            } else if (!likelyOpen) {
                devtoolsFlagged = false;
            }
        }, 1500);

        return () => {
            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange,
            );
            window.removeEventListener("blur", handleBlur);
            document.removeEventListener("contextmenu", handleContextMenu);
            document.removeEventListener("copy", handleCopyPaste);
            document.removeEventListener("paste", handleCopyPaste);
            document.removeEventListener("keydown", handleKeyDown);
            document.removeEventListener("fullscreenchange", handleFullscreenChange);
            clearInterval(devtoolsCheck);
            if (document.fullscreenElement) {
                document.exitFullscreen().catch(console.error);
            }
        };
    }, [exam, started, submittedResult, isSubmitting, recordStrike]);

    const handleSubmit = async () => {
        endedRef.current = true;
        setIsSubmitting(true);
        const answersPayload = Object.entries(answers).map(([qId, answer]) => ({
            qId: Number(qId),
            answer,
        }));
        const res = await apiFetch(
            `/student/exams/${examId}/submit`,
            session.access_token,
            {
                method: "POST",
                body: JSON.stringify({ answers: answersPayload }),
            },
        );

        if (document.fullscreenElement) {
            document.exitFullscreen().catch(console.error);
        }

        if (!res.success) {
            // Most likely reason this fails is the attempt already ended on
            // the server (timeout or integrity termination raced with this
            // submit) - refresh from the server's view instead of leaving the
            // student stuck on a dead exam screen with just a red toast.
            notifications.show({ title: "Notice", message: res.error || "This exercise has already ended.", color: "yellow" });
        }
        await loadExam();
        setIsSubmitting(false);
        // Revalidate the dashboard-wide exams list (StudentContext's SWR
        // cache) so completion counters/progress bars elsewhere (the
        // /exercises "Completion Progress" bar, dashboard stat tiles) reflect
        // this attempt immediately instead of showing stale pre-submit data
        // until the next unrelated refetch.
        refreshData();
    };

    const formatTime = (secs: number) => {
        const h = Math.floor(secs / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = secs % 60;
        return `${h > 0 ? h + ":" : ""}${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    };

    if (loading) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center min-h-screen bg-slate-50 dark:bg-[#0B1121]">
                <span className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                <p className="mt-4 text-slate-500 font-medium">
                    {isReview ? "Loading result..." : "Loading exam environment..."}
                </p>
            </div>
        );
    }

    if (submittedResult) {
        return (
            <ExamResultViewer
                submittedResult={submittedResult}
                exam={exam}
                answers={answers}
                onExit={onExit}
            />
        );
    }

    if (!exam) return <div>Failed to load exam.</div>;

    const currentQuestion = exam.questions[currentQuestionIndex];
    const answeredCount = Object.keys(answers).length;
    const percentComplete = Math.round(
        (answeredCount / exam.questions.length) * 100,
    );
    const displayName =
        session?.user?.user_metadata?.full_name ?? session?.user?.email ?? "Student";

    const unanswered = exam.questions.length - answeredCount;
    const lowTime = timeLeft < 300;

    return (
        <div
            ref={containerRef}
            className="fixed inset-0 z-[100] flex flex-col overflow-hidden bg-white text-slate-900 select-none dark:bg-[#0B1121] dark:text-slate-100"
        >
            {/* Slim header: identity + integrity strikes only. Timer, progress and submit live in the side rail. */}
            <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-4 dark:border-slate-800 md:px-8">
                <div className="flex min-w-0 items-center gap-3">
                    {LogoSrc && (
                        <NextImage src={LogoSrc} alt="SRCC logo" width={22} height={26} className="h-6 w-auto shrink-0" />
                    )}
                    <h1 className="truncate text-sm font-semibold text-slate-700 dark:text-slate-200">
                        {exam.title}
                        {exam.subject ? <span className="ml-2 font-medium text-slate-400">{exam.subject}</span> : null}
                    </h1>
                </div>
                {started && (
                    <p className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Integrity strikes{" "}
                        <span className={`tabular-nums ${strikes > 0 ? "text-red-600" : "text-slate-700 dark:text-slate-200"}`}>
                            {strikes}/{maxStrikes}
                        </span>
                    </p>
                )}
            </header>

            {!started ? (
                <div className="flex-1 overflow-y-auto px-4 py-10 md:px-8">
                    <div className="mx-auto grid max-w-4xl gap-10 md:grid-cols-[1fr_280px]">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wider text-[#F87B1B]">Before you begin</p>
                            <h2 className="mt-2 text-2xl font-semibold text-[#11224E] dark:text-white">
                                This exercise runs in a locked fullscreen session
                            </h2>
                            <ol className="mt-6 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                {[
                                    "Leaving fullscreen, switching tabs, or losing window focus counts as one integrity strike.",
                                    "Copy, paste, and developer-tool shortcuts are blocked and also count as strikes.",
                                    `${maxStrikes} strikes end the attempt and submit whatever you have answered so far.`,
                                    "Answers are saved as you go. The timer is enforced by the server.",
                                ].map((rule, i) => (
                                    <li key={i} className="grid grid-cols-[2rem_1fr] items-start gap-3 py-3 text-sm text-slate-600 dark:text-slate-300">
                                        <span className="font-semibold tabular-nums text-[#F87B1B]">{i + 1}</span>
                                        <span>{rule}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>
                        <aside className="self-start rounded-xl border border-slate-200 p-5 dark:border-slate-800">
                            <dl className="divide-y divide-slate-200 text-sm dark:divide-slate-800">
                                <div className="flex justify-between py-2">
                                    <dt className="text-slate-500">Questions</dt>
                                    <dd className="font-semibold tabular-nums">{exam.questions.length}</dd>
                                </div>
                                <div className="flex justify-between py-2">
                                    <dt className="text-slate-500">Time left</dt>
                                    <dd className="font-semibold tabular-nums">{formatTime(timeLeft)}</dd>
                                </div>
                                {exam.category && (
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">Category</dt>
                                        <dd className="truncate font-semibold">{exam.category}</dd>
                                    </div>
                                )}
                            </dl>
                            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Your timer has already started.</p>
                            <button
                                onClick={beginExam}
                                className="mt-4 w-full rounded-lg bg-[#F87B1B] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E06A0F]"
                            >
                                Enter fullscreen &amp; begin
                            </button>
                        </aside>
                    </div>
                </div>
            ) : (
                <>
                    {warningMessage && (
                        <div className="z-10 flex shrink-0 flex-wrap items-center justify-center gap-2 bg-red-600 px-4 py-2.5 text-center text-sm font-semibold text-white">
                            <AlertTriangle size={18} /> {warningMessage}
                            {fullscreenLost ? (
                                <button
                                    onClick={() => {
                                        document.documentElement.requestFullscreen().then(() => {
                                            setFullscreenLost(false);
                                            setWarningMessage("");
                                        }).catch(() => {
                                            setWarningMessage("Fullscreen was blocked - click again to retry.");
                                        });
                                    }}
                                    className="ml-4 rounded-lg bg-white px-3 py-1 font-bold text-red-600 hover:bg-red-50"
                                >
                                    Re-enter Fullscreen
                                </button>
                            ) : (
                                <button onClick={() => setWarningMessage("")} className="ml-4 underline text-white/80 hover:text-white">
                                    Dismiss
                                </button>
                            )}
                        </div>
                    )}

                    <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_320px]">
                        {/* Rail: timer, progress, navigator, submit. Sits on top for phones, on the right for desktop. */}
                        <aside className="flex max-h-[38vh] shrink-0 flex-col gap-4 overflow-y-auto border-b border-slate-200 p-4 dark:border-slate-800 lg:order-2 lg:max-h-none lg:border-b-0 lg:border-l lg:p-6">
                            <div className="flex items-end justify-between gap-4">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Time remaining</p>
                                    <p className={`mt-1 flex items-center gap-2 font-mono text-3xl font-bold tabular-nums ${lowTime ? "text-red-600" : "text-[#11224E] dark:text-white"}`}>
                                        <Clock size={22} />
                                        {formatTime(timeLeft)}
                                    </p>
                                </div>
                                <button
                                    className="rounded-lg bg-[#11224E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0B1738] disabled:opacity-50 lg:hidden"
                                    onClick={() => setConfirmSubmitOpen(true)}
                                    disabled={isSubmitting}
                                >
                                    Submit
                                </button>
                            </div>

                            <div>
                                <div className="flex justify-between text-xs font-semibold text-slate-500">
                                    <span>
                                        <span className="tabular-nums text-[#11224E] dark:text-white">{answeredCount}</span> of{" "}
                                        <span className="tabular-nums">{exam.questions.length}</span> answered
                                    </span>
                                    <span className="tabular-nums">{percentComplete}%</span>
                                </div>
                                <div className="mt-1.5 h-1 w-full bg-slate-200 dark:bg-slate-800">
                                    <div className="h-full bg-[#F87B1B] transition-all" style={{ width: `${percentComplete}%` }} />
                                </div>
                            </div>

                            <ol className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5" aria-label="Question navigator">
                                {exam.questions.map((q: any, idx: number) => {
                                    const isAnswered = !!answers[q.qId];
                                    const isCurrent = idx === currentQuestionIndex;
                                    return (
                                        <li key={q.qId}>
                                            <button
                                                onClick={() => setCurrentQuestionIndex(idx)}
                                                aria-current={isCurrent ? "step" : undefined}
                                                aria-label={`Question ${idx + 1}${isAnswered ? ", answered" : ""}`}
                                                className={`flex h-10 w-full items-center justify-center rounded-lg border text-sm font-semibold tabular-nums transition-colors ${
                                                    isCurrent
                                                        ? "border-[#F87B1B] bg-[#F87B1B] text-white"
                                                        : isAnswered
                                                          ? "border-[#11224E] bg-[#11224E] text-white"
                                                          : "border-slate-200 bg-white text-slate-500 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                                                }`}
                                            >
                                                {idx + 1}
                                            </button>
                                        </li>
                                    );
                                })}
                            </ol>

                            <div className="mt-auto hidden lg:block">
                                {unanswered > 0 && (
                                    <p className="mb-2 text-xs text-slate-500">{unanswered} unanswered</p>
                                )}
                                <button
                                    className="w-full rounded-lg bg-[#11224E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0B1738] disabled:opacity-50"
                                    onClick={() => setConfirmSubmitOpen(true)}
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? (
                                        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                                    ) : (
                                        "Submit exam"
                                    )}
                                </button>
                            </div>
                        </aside>

                        {/* Question + in-flow step controls */}
                        <main className="min-h-0 flex-1 overflow-y-auto px-4 py-8 md:px-10 lg:order-1">
                            <div className="mx-auto max-w-3xl">
                                <p className="text-xs font-semibold uppercase tracking-wider text-[#F87B1B]">
                                    Question {currentQuestionIndex + 1} of {exam.questions.length}
                                    {exam.category ? <span className="text-slate-400"> · {exam.category}</span> : null}
                                </p>
                                <h2 className="mt-2 text-2xl font-semibold leading-relaxed">{currentQuestion.text}</h2>

                                {currentQuestion.imageUrl && (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={currentQuestion.imageUrl}
                                        alt={`Question ${currentQuestionIndex + 1} illustration`}
                                        className="mt-6 max-h-80 w-auto max-w-full rounded-xl border border-slate-200 object-contain dark:border-slate-700"
                                    />
                                )}

                                <div className="mt-8">
                                    {currentQuestion.options.length === 0 ? (
                                        <textarea
                                            value={answers[currentQuestion.qId] || ""}
                                            onChange={(e) => setAnswers({ ...answers, [currentQuestion.qId]: e.target.value })}
                                            placeholder="Type your answer..."
                                            rows={6}
                                            className="w-full resize-y rounded-xl border border-slate-200 bg-white p-4 text-base text-slate-800 outline-none focus:border-[#11224E] dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-200"
                                        />
                                    ) : (
                                        <ul role="radiogroup" className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                            {currentQuestion.options.map((opt: string, idx: number) => {
                                                const isSelected = answers[currentQuestion.qId] === opt;
                                                return (
                                                    <li key={idx}>
                                                        <button
                                                            role="radio"
                                                            aria-checked={isSelected}
                                                            onClick={() => setAnswers({ ...answers, [currentQuestion.qId]: opt })}
                                                            className={`grid w-full grid-cols-[2rem_1fr] items-center gap-4 px-2 py-4 text-left transition-colors ${
                                                                isSelected ? "text-[#11224E] dark:text-white" : "text-slate-700 hover:text-[#11224E] dark:text-slate-300"
                                                            }`}
                                                        >
                                                            <span
                                                                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
                                                                    isSelected ? "bg-[#F87B1B] text-white" : "border border-slate-300 text-slate-500 dark:border-slate-600"
                                                                }`}
                                                            >
                                                                {String.fromCharCode(65 + idx)}
                                                            </span>
                                                            <span className={`text-base ${isSelected ? "font-semibold" : "font-medium"}`}>{opt}</span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    )}
                                </div>

                                <div className="mt-8 flex items-center justify-between gap-4">
                                    <button
                                        className="flex items-center gap-1 text-sm font-semibold text-slate-600 transition-colors hover:text-[#11224E] disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300"
                                        onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                                        disabled={currentQuestionIndex === 0}
                                    >
                                        <ChevronLeft size={18} /> Previous
                                    </button>
                                    <button
                                        className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-slate-300"
                                        onClick={() => {
                                            const next = { ...answers };
                                            delete next[currentQuestion.qId];
                                            setAnswers(next);
                                        }}
                                        disabled={!answers[currentQuestion.qId]}
                                    >
                                        Clear answer
                                    </button>
                                    <button
                                        className="flex items-center gap-1 text-sm font-semibold text-[#F87B1B] transition-colors hover:text-[#E06A0F] disabled:cursor-not-allowed disabled:opacity-40"
                                        onClick={() => setCurrentQuestionIndex((prev) => Math.min(exam.questions.length - 1, prev + 1))}
                                        disabled={currentQuestionIndex === exam.questions.length - 1}
                                    >
                                        Next <ChevronRight size={18} />
                                    </button>
                                </div>

                                {exam.description && (
                                    <details className="mt-10 text-sm text-slate-500 dark:text-slate-400">
                                        <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider">Instructions</summary>
                                        <p className="mt-2 whitespace-pre-wrap leading-relaxed">{exam.description}</p>
                                    </details>
                                )}
                            </div>
                        </main>
                    </div>
                </>
            )}

            <ConfirmModal
                opened={confirmSubmitOpen}
                onClose={() => setConfirmSubmitOpen(false)}
                title="Submit exam?"
                message={
                    unanswered > 0
                        ? `${unanswered} question${unanswered === 1 ? " is" : "s are"} unanswered. You cannot change your answers after submission.`
                        : "You cannot change your answers after submission. Are you sure you want to submit?"
                }
                confirmLabel="Submit Exam"
                danger={false}
                loading={isSubmitting}
                onConfirm={() => {
                    setConfirmSubmitOpen(false);
                    handleSubmit();
                }}
            />
        </div>
    );
}
