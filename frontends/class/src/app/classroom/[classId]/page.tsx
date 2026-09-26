"use client";

import React, { useState, useEffect, useRef, use } from "react";
import { LiveKitRoom, RoomAudioRenderer } from "@livekit/components-react";
import "@livekit/components-styles";
import { ArrowLeft } from "@tailgrids/icons";
import { Spinner as Loader2 } from "@/components/icons/ClassroomIcons";
import { useNotifications } from "@/lib/toast";
import { useTheme } from "next-themes";
import { useRouter, useSearchParams } from "next/navigation";

import StudentClassroom from "../../../components/StudentClassroom";
import Navbar from "../../../components/Navbar";
// Reuses the shared, cookie-backed client from lib/portal.ts -- see the
// identical comment in host's classroom/[classId]/page.tsx for why a second
// independent createClient() under the same storageKey was a real bug
// (silently read the now-empty localStorage instead of the cookie storage
// every other page in this app already migrated to).
import { supabase } from "@/lib/portal";

const getApiBaseUrl = () => {
    if (process.env.NEXT_PUBLIC_API_BASE_URL)
        return process.env.NEXT_PUBLIC_API_BASE_URL;
    if (typeof window !== "undefined")
        return `http://${window.location.hostname}:3101`;
    return "http://localhost:3101";
};

export default function StudentClassroomPage({
    params,
}: {
    params: Promise<{ classId: string }>;
}) {
    const { classId } = use(params);
    const notifications = useNotifications();
    const router = useRouter();
    const searchParams = useSearchParams();
    const classTitle = searchParams.get("title") || "Live Class";
    const teacherName = searchParams.get("teacher") || "";
    const [session, setSession] = useState<any>(null);
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [tokenLoading, setTokenLoading] = useState(false);
    const [feeBlocked, setFeeBlocked] = useState(false);
    const [roomData, setRoomData] = useState<{
        token: string;
        ws_url: string;
        recordingMode?: "livekit" | "client" | "economy";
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

        const {
            data: { user },
            error,
        } = await supabase.getUser();
        if (error || !user) {
            await supabase.signOut();
            setRedirectPath("/");
            return;
        }

        setSession(session);
        setLoading(false);
        fetchRoomToken(session);

        // Pre-join lobby's own tiny avatar (see PreJoinScreen) - this page is
        // fully standalone, not nested under StudentProvider, so it can't
        // just read avatarUrl off context.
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
                `${apiBase}/student/rooms/${classId}/join`,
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
                setRoomData({ token: data.token, ws_url: data.ws_url, recordingMode: data.recordingMode, whiteboardMode: data.whiteboardMode });
            } else {
                setFeeBlocked(!!data.feeBlocked);
                setErrorMsg(data.error || "Failed to join the classroom.");
            }
        } catch (err) {
            console.error(err);
            setErrorMsg("Network error connecting to the classroom service.");
        } finally {
            setTokenLoading(false);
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
                <Loader2 className="animate-spin text-[#F87B1B]" size={48} />
                <p className="text-slate-500 font-medium">
                    Entering classroom...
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
                        Failed to Enter Room
                    </h1>
                    <p className="text-slate-500 mb-6">{errorMsg}</p>
                    <button
                        onClick={() => router.push(feeBlocked ? "/fees" : "/")}
                        className="w-full bg-[#F87B1B] hover:bg-[#e56f10] text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2"
                    >
                        {feeBlocked ? "Go to Fees" : (<><ArrowLeft size={18} /> Back to Dashboard</>)}
                    </button>
                </div>
            </div>
        );
    }

    if (!roomData) return null;

    return (
        <LiveKitRoom
            video={false}
            // Was {echoCancellation:true, ...} - a truthy object here tells
            // LiveKitRoom to auto-publish the microphone itself on connect,
            // entirely bypassing PreJoinScreen's mic toggle and StudentClassroom's
            // handleJoin gate (which already applies these same constraints via
            // localParticipant.setMicrophoneEnabled once it decides to actually
            // turn the mic on) - this was why "Join without Camera & Mic" always
            // joined with the mic on regardless of the PreJoinScreen choice.
            audio={false}
            token={roomData.token}
            serverUrl={roomData.ws_url}
            connect={true}
            data-lk-theme={theme}
            onDisconnected={() => {
                notifications.show({
                    title: "Session ended",
                    message: "The class session has ended or you were disconnected.",
                    color: "orange",
                });
                router.push("/");
            }}
        >
            <div className="h-screen bg-[#f3f7fb] dark:bg-[#0A1836]">
                <div className="max-lg:landscape:hidden">
                    <Navbar session={session} onLogout={handleLogout} />
                </div>
                <RoomAudioRenderer />
                <StudentClassroom classId={classId} session={session} avatarUrl={avatarUrl} classTitle={classTitle} teacherName={teacherName} recordingMode={roomData.recordingMode} whiteboardMode={roomData.whiteboardMode} />
            </div>
        </LiveKitRoom>
    );
}
