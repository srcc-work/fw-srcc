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
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import ExamResultViewer from "./ExamResultViewer";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { resolveChartColor } from "@/lib/chartColors";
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
                <span className="w-8 h-8 rounded-full border-4 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                <p className="mt-4 text-slate-500 font-medium animate-pulse">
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

    return (
        <div
            ref={containerRef}
            className="fixed inset-0 z-[100] bg-slate-50 dark:bg-[#0B1121] flex flex-col overflow-hidden text-slate-900 dark:text-slate-100 select-none"
        >
            {/* Top Banner */}
            <div className="h-16 px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between shrink-0 gap-4">
                <div className="flex items-center gap-3 min-w-0">
                    {LogoSrc && (
                        <NextImage src={LogoSrc} alt="SRCC logo" width={30} height={30} className="shrink-0" />
                    )}
                    <span className="w-px h-5 bg-slate-200 dark:bg-slate-700 shrink-0" />
                    {exam.subject && (
                        <>
                            <span className="text-sky-600 dark:text-sky-400 font-bold text-sm shrink-0">
                                {exam.subject}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700 shrink-0">
                                /
                            </span>
                        </>
                    )}
                    <h1 className="font-semibold text-sm text-slate-600 dark:text-slate-300 truncate">
                        {exam.title}
                    </h1>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    <div
                        className={`flex items-center gap-2 font-mono text-sm font-bold px-3 py-1.5 rounded-lg border ${timeLeft < 300 ? "bg-red-50 text-red-600 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800/50" : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"}`}
                    >
                        <Clock size={16} />
                        {formatTime(timeLeft)} remaining
                    </div>
                    <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-slate-200 dark:border-slate-800">
                        <span
                            className="flex items-center justify-center rounded-full font-bold text-white shrink-0"
                            style={{ width: 30, height: 30, backgroundColor: resolveChartColor("ocean.6") }}
                        >
                            {displayName.charAt(0).toUpperCase()}
                        </span>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400 max-w-[120px] truncate">
                            {displayName}
                        </span>
                    </div>
                </div>
            </div>

            {!started ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-sky-50 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800/50 flex items-center justify-center">
                        <ShieldAlert size={28} className="text-sky-600 dark:text-sky-400" />
                    </div>
                    <div className="max-w-md">
                        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
                            This exercise runs in a locked-down, fullscreen environment
                        </h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400">
                            Tab switching, copy/paste, and exiting fullscreen are tracked and will count as integrity strikes. Your timer has already started - click below to enter fullscreen and begin.
                        </p>
                    </div>
                    <Button size="lg" color={resolveChartColor("ocean.6")} className="rounded-full" onClick={beginExam}>
                        Enter Fullscreen &amp; Begin
                    </Button>
                </div>
            ) : (
            <>
            {/* Warning Toast */}
            {warningMessage && (
                <div className="bg-red-600 text-white px-4 py-3 text-center text-sm font-semibold flex items-center justify-center gap-2 shadow-md z-10 flex-wrap">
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
                            className="ml-4 px-3 py-1 rounded-lg bg-white text-red-600 font-bold hover:bg-red-50"
                        >
                            Re-enter Fullscreen
                        </button>
                    ) : (
                        <button
                            onClick={() => setWarningMessage("")}
                            className="ml-4 underline text-white/80 hover:text-white"
                        >
                            Dismiss
                        </button>
                    )}
                </div>
            )}

            {/* Progress strip */}
            <div className="px-6 md:px-12 pt-4 pb-1 shrink-0 bg-slate-50 dark:bg-[#0B1121]">
                <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Question {currentQuestionIndex + 1} of{" "}
                        {exam.questions.length}
                    </span>
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {percentComplete}% Complete
                    </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                    <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${percentComplete}%`, backgroundColor: resolveChartColor("ocean.6") }}
                    />
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 flex overflow-hidden flex-col md:flex-row">
                {/* Question Area */}
                <div className="flex-1 overflow-y-auto p-6 md:p-12">
                    <div className="max-w-3xl mx-auto">
                        <h2 className="text-2xl font-semibold leading-relaxed mb-6">
                            {currentQuestion.text}
                        </h2>

                        {currentQuestion.imageUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={currentQuestion.imageUrl}
                                alt={`Question ${currentQuestionIndex + 1} illustration`}
                                className="max-h-80 w-auto max-w-full rounded-2xl border border-slate-200 dark:border-slate-700 mb-8 object-contain"
                            />
                        )}

                        {currentQuestion.options.length === 0 ? (
                            <textarea
                                value={answers[currentQuestion.qId] || ""}
                                onChange={(e) =>
                                    setAnswers({
                                        ...answers,
                                        [currentQuestion.qId]: e.target.value,
                                    })
                                }
                                placeholder="Type your answer..."
                                rows={5}
                                className="w-full p-5 rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-base font-medium text-slate-800 dark:text-slate-200 outline-none focus:border-sky-500 resize-y"
                            />
                        ) : (
                        <div className="space-y-4">
                            {currentQuestion.options.map(
                                (opt: string, idx: number) => {
                                    const isSelected =
                                        answers[currentQuestion.qId] === opt;
                                    return (
                                        <button
                                            key={idx}
                                            onClick={() =>
                                                setAnswers({
                                                    ...answers,
                                                    [currentQuestion.qId]: opt,
                                                })
                                            }
                                            className={`w-full text-left p-5 rounded-2xl border-2 transition-all flex items-center gap-4 ${
                                                isSelected
                                                    ? "border-sky-600 bg-sky-50 dark:bg-sky-900/10"
                                                    : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 hover:border-sky-300 dark:hover:border-sky-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                                            }`}
                                        >
                                            <div
                                                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected ? "border-sky-600" : "border-slate-300 dark:border-slate-600"}`}
                                            >
                                                {isSelected && (
                                                    <div className="w-2.5 h-2.5 rounded-full bg-sky-600" />
                                                )}
                                            </div>
                                            <span className="text-base font-medium text-slate-800 dark:text-slate-200 flex-1">
                                                {opt}
                                            </span>
                                            {isSelected && (
                                                <IconCheck
                                                    size={18}
                                                    className="text-sky-600 dark:text-sky-400 shrink-0"
                                                />
                                            )}
                                        </button>
                                    );
                                },
                            )}
                        </div>
                        )}
                    </div>
                </div>

                {/* Question Navigator Sidebar */}
                <div className="w-full md:w-72 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 md:p-6 flex flex-col md:overflow-y-auto overflow-x-auto gap-4 md:gap-6 shrink-0 max-h-48 md:max-h-none">
                    <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-4">
                            Question Navigator
                        </h3>
                        <div className="grid grid-cols-5 gap-2 mb-3">
                            {exam.questions.map((q: any, idx: number) => {
                                const isAnswered = !!answers[q.qId];
                                const isCurrent = idx === currentQuestionIndex;
                                return (
                                    <button
                                        key={q.qId}
                                        onClick={() => setCurrentQuestionIndex(idx)}
                                        className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-semibold border-2 transition-all ${
                                            isCurrent
                                                ? "bg-sky-600 text-white border-sky-600 shadow-md"
                                                : isAnswered
                                                  ? "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/30 dark:border-sky-800 dark:text-sky-400"
                                                  : "bg-white text-slate-600 border-slate-200 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600"
                                        }`}
                                    >
                                        {idx + 1}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="flex flex-col gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                            <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full bg-sky-200 dark:bg-sky-800 shrink-0" />
                                Answered ({answeredCount})
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full bg-sky-600 shrink-0" />
                                Current
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="w-3 h-3 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
                                Not Visited (
                                {exam.questions.length - answeredCount >= 0
                                    ? exam.questions.length - answeredCount
                                    : 0}
                                )
                            </div>
                        </div>
                    </div>

                    {(exam.category || exam.description) && (
                        <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                                Exam Details
                            </h3>
                            {exam.category && (
                                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                                    Section: {exam.category}
                                </p>
                            )}
                            {exam.description && (
                                <>
                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                        Instructions
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed whitespace-pre-wrap">
                                        {exam.description}
                                    </p>
                                </>
                            )}
                        </div>
                    )}

                    <button
                        className="mt-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-sm shadow-emerald-500/20 transition-colors font-medium text-sm disabled:opacity-50"
                        onClick={() => setConfirmSubmitOpen(true)}
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin inline-block" />
                        ) : (
                            <>
                                <CheckCircle size={16} /> Submit Exam
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* Bottom Bar */}
            <div className="h-20 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 md:px-12 flex items-center justify-between shrink-0">
                <button
                    className="px-4 md:px-6 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors font-medium text-sm flex items-center disabled:opacity-50 disabled:cursor-not-allowed"
                    onClick={() =>
                        setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))
                    }
                    disabled={currentQuestionIndex === 0}
                >
                    <ChevronLeft size={18} className="md:mr-1" /> <span className="hidden md:inline">Previous</span>
                </button>

                <button
                    className="text-xs md:text-sm font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                    onClick={() => {
                        const next = { ...answers };
                        delete next[currentQuestion.qId];
                        setAnswers(next);
                    }}
                    disabled={!answers[currentQuestion.qId]}
                >
                    Clear<span className="hidden md:inline"> Selection</span>
                </button>

                <button
                    className="flex items-center px-6 md:px-8 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl shadow-sm shadow-sky-500/20 transition-colors font-medium text-sm disabled:opacity-40 disabled:cursor-not-allowed"
                    onClick={() =>
                        setCurrentQuestionIndex((prev) =>
                            Math.min(exam.questions.length - 1, prev + 1),
                        )
                    }
                    disabled={currentQuestionIndex === exam.questions.length - 1}
                >
                    <span className="hidden md:inline">Next</span> <ChevronRight size={18} className="md:ml-1" />
                </button>
            </div>
            </>
            )}

            <ConfirmModal
                opened={confirmSubmitOpen}
                onClose={() => setConfirmSubmitOpen(false)}
                title="Submit exam?"
                message="You cannot change your answers after submission. Are you sure you want to submit?"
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
