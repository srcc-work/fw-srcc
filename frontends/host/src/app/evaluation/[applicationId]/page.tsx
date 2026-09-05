"use client";
import { useEffect, useState } from "react";
import { useSearchParams, useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import Navbar from "@/components/Navbar";
import { setEvaluationSession } from "@/lib/portal";

export default function EvaluationPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();
    const token = searchParams.get("token");

    const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
    const [evalInfo, setEvalInfo] = useState<any>(null);
    const [joining, setJoining] = useState(false);
    const [timeRemaining, setTimeRemaining] = useState<string>("");
    const [canJoin, setCanJoin] = useState(false);

    useEffect(() => {
        if (!token) {
            setStatus("error");
            return;
        }
        const fetchInfo = async () => {
            try {
                const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";
                const res = await fetch(`${apiUrl}/auth/evaluation-info?token=${token}`);
                const data = await res.json();
                if (data.success) {
                    setEvalInfo(data);
                    setStatus("ready");
                } else {
                    setStatus("error");
                }
            } catch {
                setStatus("error");
            }
        };
        fetchInfo();
    }, [token]);

    useEffect(() => {
        if (status !== "ready" || !evalInfo) return;
        const updateTimer = () => {
            const now = new Date().getTime();
            const start = new Date(evalInfo.class.scheduledFor).getTime();
            if (now >= start - 5 * 60 * 1000) {
                setCanJoin(true);
                setTimeRemaining("");
                return;
            }
            const diff = start - now;
            const hours = Math.floor(diff / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((diff % (1000 * 60)) / 1000);
            setTimeRemaining(`${hours}h ${minutes}m ${seconds}s`);
            setCanJoin(false);
        };
        updateTimer();
        const interval = setInterval(updateTimer, 1000);
        return () => clearInterval(interval);
    }, [status, evalInfo]);

    const handleJoin = async () => {
        if (!token) return;
        setJoining(true);
        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:3001";
            const res = await fetch(`${apiUrl}/auth/evaluation/session`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ token }),
            });
            const data = await res.json();
            if (data.success && data.redirect) {
                // See setEvaluationSession's own comment: supabase.setSession()
                // always validates a not-yet-expired token against GoTrue's real
                // /user endpoint, which fails for this shadow-teacher token with
                // no thrown error -- it silently produces a null session, so the
                // classroom page's own getSession() found nothing and bounced to
                // login every time. Writes the session straight into the same
                // storage the client already reads from instead.
                setEvaluationSession(token);
                router.push(data.redirect);
            } else {
                alert("Failed to join: " + (data.error || "Unknown error"));
                setJoining(false);
            }
        } catch {
            alert("Network error.");
            setJoining(false);
        }
    };

    if (status === "loading") {
        return (
            <>
                <Navbar />
                <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 pt-16">
                    <div className="animate-pulse text-gray-500">Loading evaluation details...</div>
                </div>
            </>
        );
    }

    if (status === "error") {
        return (
            <>
                <Navbar />
                <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 pt-16">
                    <Card className="p-8 max-w-md w-full text-center">
                        <h2 className="text-xl font-semibold text-red-600 mb-2">Invalid Link</h2>
                        <p className="text-gray-600 dark:text-gray-400">
                            This evaluation link is invalid or has expired. Please contact the administrator.
                        </p>
                    </Card>
                </div>
            </>
        );
    }

    return (
        <>
            <Navbar />
            <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50 dark:bg-gray-900 p-4 pt-20">
                <Card className="w-full max-w-md p-8 shadow-xl">
                    <div className="text-center mb-8">
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">
                            Teacher Evaluation
                        </h1>
                        <p className="text-gray-500 dark:text-gray-400">
                            Welcome, {evalInfo.application.fullName}
                        </p>
                    </div>

                    <div className="space-y-6">
                        <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg border border-blue-100 dark:border-blue-800">
                            <p className="text-sm font-medium text-blue-900 dark:text-blue-100 mb-1">
                                Scheduled Time
                            </p>
                            <p className="text-lg text-blue-700 dark:text-blue-300">
                                {new Date(evalInfo.class.scheduledFor).toLocaleString()}
                            </p>
                        </div>

                        {!canJoin ? (
                            <div className="text-center p-6 border-2 border-dashed border-gray-200 dark:border-gray-800 rounded-xl">
                                <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">Class starts in</p>
                                <p className="text-3xl font-mono font-semibold text-gray-900 dark:text-white">
                                    {timeRemaining}
                                </p>
                                <p className="text-xs text-gray-400 mt-4">
                                    You can join 5 minutes before the scheduled start time.
                                </p>
                            </div>
                        ) : (
                            <Button
                                className="w-full h-12 text-lg"
                                onClick={handleJoin}
                                disabled={joining}
                                loading={joining}
                            >
                                Join Classroom
                            </Button>
                        )}
                    </div>
                </Card>
            </div>
        </>
    );
}
