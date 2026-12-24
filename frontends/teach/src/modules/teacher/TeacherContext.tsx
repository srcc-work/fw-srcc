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
import useSWR from "swr";
import { LoadingScreen } from "@/components/LoadingScreen";

export type TeacherView =
    | "dashboard"
    | "schedule"
    | "students"
    | "earnings"
    | "profile"
    | "exercises"
    | "exam-details";
export type ClassItem = {
    id: string;
    title: string;
    subject?: string;
    scheduledFor: string;
    duration: number;
    status: string;
    recordingUrl?: string;
    endedAt?: string;
    courseId?: string;
    batchId?: string;
    timetableId?: string;
    agenda?: string;
    classId?: string;
    startTime?: string;
    endTime?: string;
    scheduledDate?: string;
    mode?: "ONLINE" | "OFFLINE";
    roomName?: string | null;
    scheduledEndTime?: string;
};
export type StudentItem = {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    batches?: { id: string; name: string; subject: string | null; grade: string | null }[];
    joinedAt: string;
    examsCompleted: number;
    avgScore: number;
};
export type EarningItem = {
    id: string;
    amount: number;
    classTitle: string;
    date: string;
    status: "PAID" | "PENDING";
};
export type ExamItem = {
    id: string;
    title: string;
    classTitle: string;
    submissionCount: number;
    avgScore: number;
};
export type PortalUser = {
    id?: string;
    email?: string;
    user_metadata?: { full_name?: string; role?: string };
};
export type PortalSession = { access_token: string; user: PortalUser };

interface TeacherContextProps {
    session: any;
    user: PortalUser | undefined;
    classes: ClassItem[];
    students: StudentItem[];
    earnings: EarningItem[];
    exams: ExamItem[];
    onJoin: (id: string, title?: string) => void;
    refreshData: () => Promise<void>;
    loading: boolean;
    /** Signed URL from /auth/me - the real profile picture, distinct from
     * Supabase's own (never actually set) user_metadata.avatar_url. */
    avatarUrl: string | null;
    /** Live DB-backed name from /auth/me - user.user_metadata.full_name is a
     * JWT claim baked in at token-mint time and goes stale the moment an
     * admin renames this user elsewhere, until the JWT itself refreshes. */
    fullName: string | undefined;
    /** From /auth/me + the teacher profile table - used to prefill payout
     * details (name/email/phone) instead of starting from a blank form. */
    email: string | undefined;
    phone: string | undefined;
}

const TeacherContext = createContext<TeacherContextProps | null>(null);

// Matches the exact messages authMiddleware.verifyToken throws for
// isBanned/suspendedUntil/deletedAt - any authenticated fetch can surface
// this (not just /auth/me), so this is the one choke point every useSWR
// call in this provider goes through. Signs out of Supabase (GoTrue account
// may already be gone for a deleted user, but signOut is a local no-op-safe
// call either way) and bounces to login - otherwise the user sits on a dead
// session until they happen to click something that fails.
function isAccountRevokedError(message: string) {
    return /account has been (banned|deleted)|account is suspended|two-step code/i.test(message);
}

const swrFetcher = async ([url, token]: [string, string]) => {
    try {
        const res = await apiFetch(url, token);
        if (!res.success) throw new Error(res.error || "Failed to fetch");
        return res;
    } catch (err: any) {
        if (isAccountRevokedError(err?.message || "")) {
            await supabase.signOut({ scope: "local" }).catch(() => {});
            window.location.href = getLoginUrl();
        }
        throw err;
    }
};

export function TeacherProvider({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const pathname = usePathname();
    const [session, setSession] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    // Classes/students/earnings are one combined round trip (same
    // scheduling-service, composed server-side) - exams stays separate since
    // it's served by exam-service, a different microservice.
    const { data: dashboardData, mutate: mutateDashboard } = useSWR(
        session ? ["/teacher/dashboard-data", session.access_token] : null,
        swrFetcher,
        { revalidateOnFocus: false },
    );
    const { data: examsData, mutate: mutateExams } = useSWR(
        session ? ["/teacher/exams", session.access_token] : null,
        swrFetcher,
        { revalidateOnFocus: false },
    );
    // Own fetch (not piggybacked on dashboardData) since it's read by the
    // navbar on every page, not just the profile screen - and the profile
    // screen's own separate /auth/me call already needs the freshest signed
    // URL right after an upload, so this can't just be threaded through
    // dashboard-data's cache instead.
    const { data: meData } = useSWR(session ? ["/auth/me", session.access_token] : null, swrFetcher, { revalidateOnFocus: false });
    const avatarUrl: string | null = meData?.user?.avatarUrl || null;
    const fullName: string | undefined = meData?.user?.fullName || undefined;
    const email: string | undefined = meData?.user?.email || undefined;
    const phone: string | undefined = meData?.profile?.phone || undefined;

    const classes = dashboardData?.classes || [];
    const students = dashboardData?.students || [];
    const earnings = dashboardData?.earnings || [];
    const exams = examsData?.exams || [];

    const refreshData = useCallback(async () => {
        await Promise.all([
            mutateDashboard(),
            mutateExams(),
        ]);
    }, [mutateDashboard, mutateExams]);

    const authAttempted = React.useRef(false);

    // Must be declared (and therefore run, React fires effects in declaration
    // order) BEFORE the defensive re-strip effect further down. That effect
    // unconditionally clears any hash containing "access_token" - if it ran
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
                    // router.replace was tried here instead of the raw History API -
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
                                    "TEACHER" &&
                                data.session.user.user_metadata.role !== "ADMIN"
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
            // Evaluation-class sessions (EvaluationPage's setSession call)
            // carry a real access_token but a deliberately empty
            // refresh_token -- there's no real GoTrue user behind them to
            // refresh against. Calling refreshSession() on one doesn't just
            // fail quietly: gotrue-js treats that rejection as a genuine
            // "this session is dead" signal, clears its in-memory session,
            // and fires an auth event with session:null -- which the
            // onAuthStateChange listener below reacts to by redirecting
            // straight back to login. Confirmed live: clicking "Join
            // Classroom" on a real eval link bounced to the login page
            // every time until this was skipped for eval sessions.
            const isEvalSession = currentSession?.user?.user_metadata?.isEvaluation === true;
            if (currentSession && !isEvalSession) {
                try {
                    // Activate portal to ensure JWT has correct per-portal role
                    await apiFetch(
                        "/auth/activate-portal",
                        currentSession.access_token,
                        { method: "POST" },
                    );
                    // Refresh session to pull updated user_metadata into local JWT
                    const { data, error } =
                        await supabase.refreshSession();
                    if (data?.session && !error) {
                        currentSession = data.session;
                    }
                } catch (err) {
                    console.error("Portal activation failed:", err);
                }
            }
            if (currentSession) {
                setSession(currentSession);

                // Also check legacy role as fallback
                const role =
                    currentSession.user.user_metadata.host_role ||
                    currentSession.user.user_metadata.role;
                if (role !== "TEACHER" && role !== "ADMIN") {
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
    // above - its own cached copy of the URL still had the hash, and it gets
    // reapplied on the next navigation. Defensively strip it again after every
    // route change so a live session token never lingers visible in the address
    // bar, browser history, or referrer headers. Declared AFTER the effect above
    // - see the comment up there for why that ordering matters.
    useEffect(() => {
        if (typeof window !== "undefined" && window.location.hash.includes("access_token")) {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
        }
    }, [pathname]);

    const onJoin = (id: string, title?: string) => {
        // A class held in a room has nothing to join: go to its attendance instead.
        if (classes.find((c: ClassItem) => c.id === id || c.classId === id)?.mode === "OFFLINE") return router.push(`/attendance?class=${id}`);
        const url = title ? `/classroom/${id}?title=${encodeURIComponent(title)}` : `/classroom/${id}`;
        window.open(url, "_blank");
    };

    if (loading) return <LoadingScreen />;

    return (
        <TeacherContext.Provider
            value={{
                session,
                user: session?.user,
                classes,
                students,
                earnings,
                exams,
                onJoin,
                refreshData,
                loading,
                avatarUrl,
                fullName,
                email,
                phone,
            }}
        >
            {children}
        </TeacherContext.Provider>
    );
}

export function useTeacher() {
    const context = useContext(TeacherContext);
    if (!context)
        throw new Error("useTeacher must be used within TeacherProvider");
    return context;
}
