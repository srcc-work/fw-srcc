"use client";
import React, {
    createContext,
    useContext,
    useEffect,
    useState,
    useCallback,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { apiFetch, getLoginUrl } from "@/lib/portal";
import { supabase } from "@/lib/portal";
import useSWR, { SWRConfig } from "swr";
import { LoadingScreen } from "@/components/LoadingScreen";

export type StudentView =
    | "dashboard"
    | "schedule"
    | "enrollments"
    | "profile"
    | "course-details"
    | "exercises";
export type ClassItem = {
    id: string;
    title: string;
    scheduledFor: string;
    duration: number;
    status: string;
    recordingUrl?: string;
    endedAt?: string;
    courseId?: string;
    batchId?: string;
    classId?: string;
    timetableId?: string;
    teacherName?: string;
    agenda?: string;
    startTime?: string;
    endTime?: string;
    scheduledDate?: string;
    subject?: string;
};
export type SubmissionItem = {
    id: string;
    examTitle: string;
    classTitle: string;
    score: number;
    submittedAt: string;
    title?: string;
    maxScore?: number;
    courseTitle?: string;
    category?: string;
    subject?: string;
};
export type ExamItem = {
    id: string;
    title: string;
    description: string;
    duration: number;
    type: string;
    totalQuestions: number;
    isPublished: boolean;
    status?: string;
    courseTitle?: string;
    classTitle?: string;
    questionCount?: number;
    durationMinutes?: number;
    submissionId?: string;
    score?: number;
    maxScore?: number;
    subject?: string;
    startTime?: string | null;
    endTime?: string | null;
};
export type PortalUser = {
    id?: string;
    email?: string;
    user_metadata?: { full_name?: string; role?: string };
};
export type PortalSession = { access_token: string; user: PortalUser };
export type TrialStatus = {
    demoTrialsUsed: number;
    demoTrialLimit: number;
    hasActiveCourse: boolean;
    locked: boolean;
};

interface StudentContextProps {
    session: any;
    user: PortalUser | undefined;
    classes: ClassItem[];
    submissions: SubmissionItem[];
    exams: ExamItem[];
    trialStatus: TrialStatus | undefined;
    onJoin: (id: string) => void;
    refreshData: () => Promise<void>;
    loading: boolean;
    /** Signed URL from /auth/me — the real profile picture, distinct from
     * Supabase's own (never actually set) user_metadata.avatar_url. */
    avatarUrl: string | null;
}

const StudentContext = createContext<StudentContextProps | null>(null);

// Matches the exact messages authMiddleware.verifyToken throws for
// isBanned/suspendedUntil/deletedAt — any authenticated fetch can surface
// this (not just /auth/me), so this is the one choke point every useSWR
// call in this provider goes through. Signs out of Supabase (GoTrue account
// may already be gone for a deleted user, but signOut is a local no-op-safe
// call either way) and bounces to login — otherwise the user sits on a dead
// session until they happen to click something that fails.
function isAccountRevokedError(message: string) {
    return /account has been (banned|deleted)|account is suspended/i.test(message);
}

const swrFetcher = async ([url, token]: [string, string]) => {
    try {
        const res = await apiFetch(url, token);
        if (!res.success) throw new Error(res.error || "Failed to fetch");
        return res;
    } catch (err: any) {
        if (isAccountRevokedError(err?.message || "")) {
            await supabase.auth.signOut().catch(() => {});
            window.location.href = getLoginUrl();
        }
        throw err;
    }
};

export function StudentProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const [session, setSession] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    // Integrate SWR for state management and automatic updates
    const { data: classesData, mutate: mutateClasses } = useSWR(
        session ? ["/student/classes", session.access_token] : null,
        swrFetcher,
        { revalidateOnFocus: false, dedupingInterval: 10_000 },
    );
    const { data: examsData, mutate: mutateExams } = useSWR(
        session ? ["/student/exams", session.access_token] : null,
        swrFetcher,
        { revalidateOnFocus: false, dedupingInterval: 10_000 },
    );
    // Own fetch (not piggybacked on classesData) — read by the navbar on
    // every page, not just the profile screen.
    const { data: meData } = useSWR(session ? ["/auth/me", session.access_token] : null, swrFetcher, { revalidateOnFocus: false });
    const avatarUrl: string | null = meData?.user?.avatarUrl || null;
    // Unlike classes/exams, trial status drives the dashboard lock — it must catch
    // "your demo just finished" without a manual reload, so it revalidates on focus
    // (returning from the classroom tab/route) and polls once a minute.
    const { data: trialStatusData, mutate: mutateTrialStatus } = useSWR(
        session ? ["/student/trial-status", session.access_token] : null,
        swrFetcher,
        { revalidateOnFocus: true, refreshInterval: 60_000, dedupingInterval: 10_000 },
    );

    const classes = classesData?.classes || [];
    const exams = examsData?.exams || [];
    const submissions = (examsData?.exams || []).filter(
        (e: any) => e.status === "COMPLETED",
    );
    const trialStatus: TrialStatus | undefined = trialStatusData
        ? {
              demoTrialsUsed: trialStatusData.demoTrialsUsed,
              demoTrialLimit: trialStatusData.demoTrialLimit,
              hasActiveCourse: trialStatusData.hasActiveCourse,
              locked: trialStatusData.locked,
          }
        : undefined;

    const refreshData = useCallback(async () => {
        await Promise.all([mutateClasses(), mutateExams(), mutateTrialStatus()]);
    }, [mutateClasses, mutateExams, mutateTrialStatus]);

    const authAttempted = React.useRef(false);

    // Must be declared (and therefore run, React fires effects in declaration
    // order) BEFORE the defensive re-strip effect further down. That effect
    // unconditionally clears any hash containing "access_token" — if it ran
    // first on the very first mount, it would wipe out a fresh login's hash
    // before this effect ever got to read it, silently falling through to "no
    // session found" and bouncing straight back to login. This exact ordering
    // bug was reproduced and confirmed as the admin portal's login redirect
    // loop; fixed there and preemptively fixed here too since this file has
    // the identical two-effect shape.
    useEffect(() => {
        if (authAttempted.current) return;
        authAttempted.current = true;

        const handleAuth = async () => {
            // Check for hash fragment containing session tokens (from auth portal redirect)
            if (typeof window !== "undefined" && window.location.hash) {
                const hashParams = new URLSearchParams(
                    window.location.hash.substring(1),
                );
                const at = hashParams.get("access_token");
                const rt = hashParams.get("refresh_token");
                if (at && rt) {
                    // Clear the hash immediately to prevent double-firing. (Next's
                    // router.replace was tried here instead of the raw History API —
                    // it turned out to actively preserve the existing hash fragment
                    // across the navigation instead of clearing it, presumably for
                    // anchor-scroll support, making things worse. The raw API is the
                    // one that reliably clears it; the stray-hash-reappearing-on-nav
                    // issue is handled separately below by re-stripping on every
                    // route change.)
                    window.history.replaceState(
                        null,
                        "",
                        window.location.pathname,
                    );
                    try {
                        const { data, error } = await supabase.setSession({
                            access_token: at,
                            refresh_token: rt,
                        });
                        if (error) console.error("setSession error:", error);
                        if (data?.session) {
                            setSession(data.session);
                            if (
                                data.session.user.user_metadata.role !==
                                "STUDENT"
                            ) {
                                window.location.href = getLoginUrl();
                                return;
                            }
                            setLoading(false);
                            return;
                        }
                    } catch (e) {
                        console.error("Failed to set session from hash", e);
                    }
                }
            }

            const {
                data: { session: initialSession },
            } = await supabase.getSession();

            let currentSession = initialSession;
            if (currentSession) {
                try {
                    await apiFetch(
                        "/auth/activate-portal",
                        currentSession.access_token,
                        { method: "POST" },
                    );
                    const { data, error } =
                        await supabase.refreshSession();
                    if (data?.session && !error) {
                        currentSession = data.session;
                    }
                } catch (err) {
                    console.error("Portal activation failed:", err);
                }

                setSession(currentSession);

                const role =
                    currentSession.user.user_metadata.learn_role ||
                    currentSession.user.user_metadata.role;
                if (role !== "STUDENT") {
                    window.location.href = getLoginUrl();
                    return;
                }
                setLoading(false);
            } else {
                window.location.href = getLoginUrl();
            }
        };

        handleAuth();

        const {
            data: { subscription },
        } = supabase.onAuthStateChange((event, session) => {
            setSession(session);
            // Prevent race condition: don't redirect on the first event if we are processing a hash redirect
            if (
                !session &&
                event !== "INITIAL_SESSION" &&
                typeof window !== "undefined" &&
                !window.location.hash.includes("access_token")
            ) {
                window.location.href = getLoginUrl();
            }
        });

        return () => subscription.unsubscribe();
    }, [router]);

    // Next's App Router client-side navigation (router.push, <Link>, including the
    // sidebar logo/nav clicks) can reintroduce a stale access_token/refresh_token
    // hash that was already stripped from the URL bar with the raw History API
    // above — its own cached copy of the URL still had the hash, and it gets
    // reapplied on the next navigation. Defensively strip it again after every
    // route change so a live session token never lingers visible in the address
    // bar, browser history, or referrer headers. Declared AFTER the effect above
    // — see the comment up there for why that ordering matters.
    useEffect(() => {
        if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
    }, [pathname]);

    const onJoin = (id: string) => {
        const cls = classes.find((c: ClassItem) => c.id === id);
        const params = new URLSearchParams();
        if (cls?.title) params.set("title", cls.title);
        if (cls?.teacherName) params.set("teacher", cls.teacherName);
        const qs = params.toString();
        window.open(`/classroom/${id}${qs ? `?${qs}` : ""}`, "_blank");
    };

    if (loading) return <LoadingScreen />;

    return (
        <SWRConfig
            value={{
                dedupingInterval: 10_000,
                errorRetryCount: 2,
                revalidateOnFocus: false,
            }}
        >
            <StudentContext.Provider
                value={{
                    session,
                    user: session?.user,
                    classes,
                    submissions,
                    exams,
                    trialStatus,
                    onJoin,
                    refreshData,
                    loading,
                    avatarUrl,
                }}
            >
                {children}
            </StudentContext.Provider>
        </SWRConfig>
    );
}

export function useStudent() {
    const context = useContext(StudentContext);
    if (!context)
        throw new Error("useStudent must be used within StudentProvider");
    return context;
}
