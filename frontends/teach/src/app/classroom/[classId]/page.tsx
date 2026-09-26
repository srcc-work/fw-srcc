"use client";

import React, { useState, useEffect, useRef, use } from "react";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import "@livekit/components-styles";
import { ArrowLeft } from "@tailgrids/icons";
import { Spinner } from "@/components/icons/ClassroomIcons";
import { useTheme } from "next-themes";
import { useRouter, useSearchParams } from "next/navigation";
import TeacherClassroom from "../../../components/TeacherClassroom";
import Navbar from "../../../components/Navbar";
// Reuses the shared, cookie-backed client from lib/portal.ts instead of a
// second independent createClient() call under the same storageKey - a
// second instance with no `storage: cookieStorage` override silently fell
// back to the (now-empty, post-migration) localStorage, reading no session
// at all and immediately bouncing this page to "/" despite the user being
// genuinely logged in everywhere else in the app. "Standalone, not nested
// under TeacherProvider" (this page's own original design intent) just means
// it doesn't read auth state through the context tree -- it never required a
// SEPARATE client instance, and having one was the actual bug.
import { supabase } from "@/lib/portal";

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL)
        return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined")
        return `http://${window.location.hostname}:3101`;
    return "http://localhost:3101";
};

export default function TeacherClassroomPage({
    params,
}: {
    params: Promise<{ classId: string }>;
}) {
    const { classId } = use(params);
    const router = useRouter();
    const searchParams = useSearchParams();
    const classTitle = searchParams.get("title") || undefined;
    const [session, setSession] = useState<any>(null);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [tokenLoading, setTokenLoading] = useState(false);
    const [roomData, setRoomData] = useState<{
        token: string;
        ws_url: string;
        recordingMode?: "livekit" | "client" | "economy";
        recordingEnabled?: boolean;
        whiteboardMode?: "whiteboard" | "screenshare";
    } | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const { theme } = useTheme();
    const [redirectPath, setRedirectPath] = useState<string | null>(null);
    const gotSessionRef = useRef(false);

    useEffect(() => {
        if (redirectPath) {
            router.push(redirectPath);
        }
    }, [redirectPath, router]);

    useEffect(() => {
        fetchSession();

        const {
            data: { subscription },
        } = supabase.onAuthStateChange((_event, currentSession) => {
            if (currentSession) {
                gotSessionRef.current = true;
                setSession(currentSession);
            } else if (gotSessionRef.current) {
                // Only a real sign-out (a session existed, then went away)
                // redirects here - see fetchSession's doc comment for why an
                // initial null read must NOT bounce immediately.
                setRedirectPath("/");
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    const fetchSession = async (isRetry = false) => {
        const {
            data: { session },
        } = await supabase.getSession();
        if (!session) {
            if (gotSessionRef.current) return;
            if (!isRetry) {
                // A fresh page load can race Supabase's own session/token-
                // refresh hydration from storage - confirmed this bounced a
                // real, already-signed-in user to "/" even though a valid
                // session existed a moment later. Give it one real retry
                // before giving up.
                setTimeout(() => fetchSession(true), 800);
            } else {
                setRedirectPath("/");
            }
            return;
        }
        gotSessionRef.current = true;

        const isEval = session.user?.user_metadata?.isEvaluation;
        if (!isEval) {
            const {
                data: { user },
                error,
            } = await supabase.getUser();
            if (error || !user) {
                await supabase.signOut();
                setRedirectPath("/");
                return;
            }
        }

        // host_role is the portal-specific claim stamped by /auth/activate-portal
        // (see TeacherContext.tsx and api/get-token/route.ts, which already check
        // it) - the generic `role` field reflects whichever portal a multi-role
        // user (e.g. someone who is both a teacher and a student) last activated
        // and can legitimately say something other than TEACHER here.
        const role = session.user?.user_metadata?.host_role || session.user?.user_metadata?.role;
        if (role !== "TEACHER" && role !== "ADMIN") {
            setRedirectPath("/");
            return;
        }

        setSession(session);
        setLoading(false);
        fetchRoomToken(session);

        // Pre-join lobby's own tiny avatar (see PreJoinScreen) - this page is
        // fully standalone (its own Supabase client, own fetches), not nested
        // under TeacherProvider, so it can't just read avatarUrl off context.
        fetch(`${getApiBaseUrl()}/auth/me`, { headers: { Authorization: `Bearer ${session.access_token}` } })
            .then((res) => res.json())
            .then((data) => setAvatarUrl(data?.user?.avatarUrl || null))
            .catch(() => {});
    };

    const fetchRoomToken = async (currentSession: any) => {
        setTokenLoading(true);
        setErrorMsg(null);
        try {
            const apiBase = getApiBaseUrl();
            const res = await fetch(
                `${apiBase}/teacher/rooms/${classId}/join`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${currentSession.access_token}`,
                    },
                },
            );
            const data = await res.json();
            if (data.success) {
                setRoomData({ token: data.token, ws_url: data.ws_url, recordingMode: data.recordingMode, recordingEnabled: data.recordingEnabled, whiteboardMode: data.whiteboardMode });
            } else {
                setErrorMsg(data.error || "Failed to start the host room.");
            }
        } catch (err) {
            console.error(err);
            setErrorMsg("Network error connecting to the classroom service.");
        } finally {
            setTokenLoading(false);
        }
    };

    const handleEndClass = async () => {
        if (!session) return;

        try {
            const apiBase = getApiBaseUrl();
            await fetch(`${apiBase}/teacher/classes/${classId}/end`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${session.access_token}`,
                },
            });
        } catch (err) {
            console.error(err);
        }
    };

    const handleLogout = async () => {
        await supabase.signOut();
        router.push("/");
    };

    if (loading || tokenLoading) {
        return (
            <div className="min-h-screen pt-14 flex flex-col items-center justify-center bg-[#f3f7fb] dark:bg-[#0A1836] gap-4">
                <Navbar session={session} onLogout={handleLogout} />
                <Spinner className="text-[#F87B1B]" size={48} />
                <p className="text-slate-500 font-medium">
                    Starting live session as host...
                </p>
            </div>
        );
    }

    if (errorMsg) {
        return (
            <div className="min-h-screen pt-14 flex flex-col items-center justify-center bg-[#f3f7fb] dark:bg-[#0A1836] px-4">
                <Navbar session={session} onLogout={handleLogout} />
                <div className="bg-white dark:bg-[#11224E] p-8 rounded-2xl text-center border border-slate-200 dark:border-[#1D3163] max-w-md w-full">
                    <h1 className="text-2xl font-bold mb-4 text-red-600">
                        Failed to Start Room
                    </h1>
                    <p className="text-slate-500 mb-6">{errorMsg}</p>
                    <button
                        onClick={() => router.push("/")}
                        className="w-full bg-[#F87B1B] hover:bg-[#E06A0F] text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2"
                    >
                        <ArrowLeft size={18} /> Back to Dashboard
                    </button>
                </div>
            </div>
        );
    }

    if (!roomData) return null;

    return (
        <>
            <LiveKitRoom
                video={false}
                // Was {echoCancellation:true, ...} - a truthy object here tells
                // LiveKitRoom to auto-publish the microphone itself on connect,
                // entirely bypassing PreJoinScreen's mic toggle and TeacherClassroom's
                // handleJoin gate (which already applies these same constraints via
                // localParticipant.setMicrophoneEnabled once it decides to actually
                // turn the mic on) - this was why "Join without Camera & Mic" always
                // joined with the mic on regardless of the PreJoinScreen choice.
                audio={false}
                token={roomData.token}
                serverUrl={roomData.ws_url}
                connect={true}
                data-lk-theme={theme}
                className="h-screen w-full"
                onDisconnected={() => router.push("/")}
            >
                <div className="h-screen bg-[#f3f7fb] dark:bg-[#0A1836]">
                    {/* Hidden only in phone landscape (narrow + landscape) -
                        that's the one orientation with barely enough height
                        to spare; portrait, tablet, and desktop all keep it. */}
                    <div className="max-lg:landscape:hidden">
                        <Navbar session={session} onLogout={handleLogout} />
                    </div>
                    <RoomAudioRenderer />
                    <TeacherClassroom
                        classId={classId}
                        session={session}
                        avatarUrl={avatarUrl}
                        classTitle={classTitle}
                        onEndClassRequest={handleEndClass}
                        recordingMode={roomData.recordingMode}
                        recordingEnabled={roomData.recordingEnabled}
                        whiteboardMode={roomData.whiteboardMode}
                    />
                </div>
            </LiveKitRoom>
        </>
    );
}
