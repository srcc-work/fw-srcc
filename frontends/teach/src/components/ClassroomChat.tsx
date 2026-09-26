"use client";

import React, { useEffect, useImperativeHandle, useRef, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { Send1, Paperclip2, FileFormatPdf, FileText, Gallery, Close, BarChart2 } from "@tailgrids/icons";
import { Exit as IconDoorEnter } from "@tailgrids/icons";
import { Spinner } from "@/components/icons/ClassroomIcons";
import { getWsBaseUrl, getApiBaseUrl } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
const Send = (p: any) => <Send1 {...p} />;
const Paperclip = (p: any) => <Paperclip2 {...p} />;

// Same allowlist enforced again server-side (ws-handler.ts's validateAttachment
// and classroom-controllers.ts's generateChatAttachmentUploadUrl) - this is
// just a fast client-side reject, not the actual security boundary.
const ATTACHMENT_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.gif";
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

function AttachmentIcon({ fileType, size = 20 }: { fileType: string; size?: number }) {
    if (fileType === "application/pdf") return <FileFormatPdf size={size} />;
    if (fileType.startsWith("image/")) return <Gallery size={size} />;
    return <FileText size={size} />;
}

function formatFileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ClassroomChatProps {
    token?: string;
    classId?: string;
    userId?: string;
    userRole?: string;
    userName?: string;
    sessionId?: string | null;
    onNewMessage?: () => void;
    onRecordingEvent?: (payload: any) => void; // class_ending | recording_confirmed | all_tracks_confirmed | recording_incident
    onPollEvent?: (payload: any) => void; // POLL_CREATED | POLL_CLOSED | POLL_SUBMIT_ACK | POLL_YOUR_RESULT | POLL_ERROR
    onShowPollResults?: (pollId: string) => void;
}

export interface ClassroomChatHandle {
    // Sends a poll WS message (POLL_CREATE/POLL_SUBMIT/POLL_CLOSE) over the
    // same classroom socket chat uses - polls piggyback on this connection
    // rather than opening a second one.
    sendPoll: (payload: Record<string, unknown>) => void;
}

interface ChatAttachment {
    url: string;
    fileName: string;
    fileType: string;
    fileSize: number;
}

interface ChatMessage {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    content: string;
    attachment?: ChatAttachment;
    timestamp: number;
}

// Attachment messages store their real payload as JSON in `content` (same
// __marker convention as __system messages) - parse it back out once here so
// every call site (chat_history + live chat_message) shares one implementation.
function parseAttachmentContent(raw: string): { text: string; attachment?: ChatAttachment } {
    try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.__attachment) {
            return {
                text: parsed.text || "",
                attachment: { url: parsed.url, fileName: parsed.fileName, fileType: parsed.fileType, fileSize: parsed.fileSize },
            };
        }
    } catch {}
    return { text: raw };
}

interface SystemEvent {
    id: string;
    type: "joined" | "left";
    name: string;
    timestamp: number;
}

interface PollLogEvent {
    id: string;
    pollId: string;
    questionText: string;
    timestamp: number;
}

interface PollResultCard {
    id: string;
    questionText: string;
    top: { rank: number; name: string }[];
    totalSubmissions: number;
    timestamp: number;
}

type ChatItem =
    | { kind: "pollResult"; data: PollResultCard }
    | { kind: "message"; data: ChatMessage }
    | { kind: "system"; data: SystemEvent }
    | { kind: "poll"; data: PollLogEvent };

const SystemEventItem = React.memo(
    ({
        ev,
        formatTime,
    }: {
        ev: SystemEvent;
        formatTime: (ts: number) => string;
    }) => {
        return (
            <div
                style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "4px 0",
                }}
            >
                <div
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        padding: "4px 10px",
                        borderRadius: "999px",
                        background:
                            ev.type === "joined"
                                ? "rgba(34,197,94,0.12)"
                                : "rgba(148,163,184,0.12)",
                        border: `1px solid ${ev.type === "joined" ? "rgba(34,197,94,0.25)" : "rgba(148,163,184,0.2)"}`,
                        fontSize: "11.5px",
                        fontWeight: 600,
                        color: ev.type === "joined" ? "#059669" : "#64748b",
                    }}
                >
                    <span
                        style={{
                            width: "6px",
                            height: "6px",
                            borderRadius: "50%",
                            background:
                                ev.type === "joined" ? "#059669" : "#94a3b8",
                            flexShrink: 0,
                        }}
                    />
                    <span>{ev.name}</span>
                    <span style={{ fontWeight: 400 }}>
                        {ev.type === "joined" ? "joined" : "left"}
                    </span>
                    <span
                        style={{
                            color: "#94a3b8",
                            fontWeight: 400,
                            fontSize: "10px",
                        }}
                    >
                        {formatTime(ev.timestamp)}
                    </span>
                </div>
            </div>
        );
    },
);
SystemEventItem.displayName = "SystemEventItem";

const PollResultItem = React.memo(({ ev, formatTime }: { ev: PollResultCard; formatTime: (ts: number) => string }) => (
    <div className="my-1 flex justify-center">
        <div className="w-[92%] rounded-xl border border-slate-200 bg-white px-3 py-2.5 dark:border-[#1D3163] dark:bg-[#11224E]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-[#9AA8C7]">Poll results</p>
            <p className="mt-0.5 text-sm font-semibold text-[#11224E] dark:text-white">{ev.questionText || "Poll"}</p>
            {ev.top.length === 0 ? (
                <p className="mt-1 text-xs text-slate-500 dark:text-[#9AA8C7]">No answers submitted.</p>
            ) : (
                <ol className="mt-1.5 divide-y divide-slate-100 border-y border-slate-200 text-xs dark:divide-[#1D3163] dark:border-[#1D3163]">
                    {ev.top.map((t) => (
                        <li key={t.rank} className="flex items-center gap-2 py-1 text-slate-700 dark:text-slate-200">
                            <span className={`w-4 font-bold tabular-nums ${t.rank === 1 ? "text-[#F87B1B]" : "text-slate-500"}`}>{t.rank}</span>
                            <span className="min-w-0 truncate">{t.name}</span>
                        </li>
                    ))}
                </ol>
            )}
            <p className="mt-1 text-[10px] text-slate-500 dark:text-[#9AA8C7]">
                {ev.totalSubmissions} {ev.totalSubmissions === 1 ? "answer" : "answers"} - {formatTime(ev.timestamp)}
            </p>
        </div>
    </div>
));
PollResultItem.displayName = "PollResultItem";

const PollLogItem = React.memo(
    ({
        ev,
        formatTime,
        onShowResults,
    }: {
        ev: PollLogEvent;
        formatTime: (ts: number) => string;
        onShowResults?: (pollId: string) => void;
    }) => {
        return (
            <div style={{ display: "flex", justifyContent: "center", margin: "4px 0" }}>
                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: "6px",
                        padding: "10px 14px",
                        borderRadius: "14px",
                        background: "var(--chat-bubble-remote, #e2e8f0)",
                        border: "1px solid var(--chat-border, #e2e8f0)",
                        maxWidth: "90%",
                    }}
                >
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--chat-text-remote, #0f172a)", textAlign: "center", display: "inline-flex", alignItems: "center", gap: "4px" }}>
                        <BarChart2 size={14} /> Poll: {ev.questionText}
                    </span>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <button
                            type="button"
                            onClick={() => onShowResults?.(ev.pollId)}
                            style={{
                                fontSize: "11px",
                                fontWeight: 700,
                                color: "#ffffff",
                                background: "var(--chat-accent, #F87B1B)",
                                border: "none",
                                borderRadius: "999px",
                                padding: "4px 12px",
                                cursor: "pointer",
                            }}
                        >
                            Show results
                        </button>
                        <span style={{ fontSize: "10px", color: "#94a3b8" }}>{formatTime(ev.timestamp)}</span>
                    </div>
                </div>
            </div>
        );
    },
);
PollLogItem.displayName = "PollLogItem";

const ChatMessageItem = React.memo(
    ({
        msg,
        isLocal,
        formatTime,
    }: {
        msg: ChatMessage;
        isLocal: boolean;
        formatTime: (ts: number) => string;
    }) => {
        return (
            <div
                style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: isLocal ? "flex-end" : "flex-start",
                }}
            >
                {!isLocal && (
                    <span
                        style={{
                            fontSize: "11px",
                            fontWeight: 600,
                            color: "#64748b",
                            marginBottom: "3px",
                            paddingLeft: "4px",
                        }}
                    >
                        {msg.senderName}{" "}
                        <span style={{ fontWeight: 400, color: "#94a3b8", fontSize: "10px" }}>
                            [{shortId(msg.senderId)}]
                        </span>
                    </span>
                )}
                {msg.attachment && (
                    <a
                        href={msg.attachment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            maxWidth: "80%",
                            padding: "8px 10px",
                            marginBottom: msg.content ? "4px" : 0,
                            borderRadius: "14px",
                            background: isLocal ? "var(--chat-quote-local, #e2e8f0)" : "var(--chat-bubble-remote, #e2e8f0)",
                            border: "1px solid rgba(148,163,184,0.25)",
                            textDecoration: "none",
                            color: "var(--chat-text-remote, #0f172a)",
                        }}
                    >
                        <AttachmentIcon fileType={msg.attachment.fileType} />
                        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                            <span style={{ fontSize: "12.5px", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "180px" }}>
                                {msg.attachment.fileName}
                            </span>
                            <span style={{ fontSize: "10.5px", color: "#94a3b8" }}>{formatFileSize(msg.attachment.fileSize)}</span>
                        </div>
                    </a>
                )}
                {msg.content && (
                    <div
                        style={{
                            maxWidth: "80%",
                            padding: "8px 12px",
                            borderRadius: isLocal
                                ? "18px 18px 4px 18px"
                                : "18px 18px 18px 4px",
                            background: isLocal
                                ? "var(--chat-bubble-local, #F87B1B)"
                                : "var(--chat-bubble-remote, #e2e8f0)",
                            color: isLocal
                                ? "#ffffff"
                                : "var(--chat-text-remote, #0f172a)",
                            fontSize: "13.5px",
                            lineHeight: "1.45",
                            wordBreak: "break-word",
                        }}
                    >
                        {msg.content}
                    </div>
                )}
                <span
                    style={{
                        fontSize: "10px",
                        color: "#94a3b8",
                        marginTop: "3px",
                        paddingLeft: "4px",
                        paddingRight: "4px",
                    }}
                >
                    {formatTime(msg.timestamp)}
                </span>
            </div>
        );
    },
);
ChatMessageItem.displayName = "ChatMessageItem";

const ClassroomChat = React.forwardRef<ClassroomChatHandle, ClassroomChatProps>(function ClassroomChat({
    token,
    classId,
    userId,
    userRole,
    userName,
    sessionId,
    onNewMessage,
    onRecordingEvent,
    onPollEvent,
    onShowPollResults,
}, ref) {
    const room = useRoomContext();
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [systemEvents, setSystemEvents] = useState<SystemEvent[]>([]);
    const [pollLogEvents, setPollLogEvents] = useState<PollLogEvent[]>([]);
    const [pollResults, setPollResults] = useState<PollResultCard[]>([]);
    const pollLogRef = useRef<PollLogEvent[]>([]);
    pollLogRef.current = pollLogEvents;
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [attachError, setAttachError] = useState<string | null>(null);
    const [joinRequests, setJoinRequests] = useState<{ requesterId: string; requesterName: string }[]>([]);
    const [uploading, setUploading] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const bottomRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const selfJoinedRef = useRef(false);
    // Per-identity cooldown so a flaky connection flapping in/out (see
    // publishLiveSync's congestion-backoff fix) doesn't turn into a rapid
    // dinging alarm -- one join/leave chime per identity per debounce window.
    const lastSoundAtRef = useRef<Map<string, number>>(new Map());
    const SOUND_DEBOUNCE_MS = 4000;
    const playJoinLeaveSound = React.useCallback((identity: string, type: "join" | "leave") => {
        const now = Date.now();
        const last = lastSoundAtRef.current.get(identity) ?? 0;
        if (now - last < SOUND_DEBOUNCE_MS) return;
        lastSoundAtRef.current.set(identity, now);
        try {
            const audio = new Audio(`/sounds/${type}.wav`);
            audio.volume = 1.0;
            audio.play().catch(() => {});
        } catch {}
    }, []);

    const localIdentity = room.localParticipant.identity;
    const localName = room.localParticipant.name || userName || localIdentity;
    const localUserId = userId || localIdentity;
    const localUserRole = userRole?.toUpperCase();

    const handleWsMessage = React.useCallback(
        (payload: any) => {
            if (payload.event === "chat_history") {
                const chatMsgs: ChatMessage[] = [];
                const sysEvents: SystemEvent[] = [];

                const pollEvents: PollLogEvent[] = [];
                for (const m of payload.messages) {
                    try {
                        const parsed = JSON.parse(m.content);
                        if (parsed.__system) {
                            if (parsed.event === "poll") {
                                pollEvents.push({
                                    id: m.id,
                                    pollId: parsed.pollId,
                                    questionText: parsed.questionText,
                                    timestamp: new Date(m.timestamp).getTime(),
                                });
                            } else if (parsed.event === "joined" || parsed.event === "left") {
                                sysEvents.push({
                                    id: m.id,
                                    type: parsed.event,
                                    name: parsed.name || m.senderName || "Unknown",
                                    timestamp: new Date(m.timestamp).getTime(),
                                });
                            }
                            // Anything else (CONNECTION_QUALITY_POOR, TRACK_MUTED,
                            // ROOM_RECONNECTING, ...) is a diagnostic event mirrored
                            // into chat_history by classroom-controllers.ts for a
                            // different consumer (recording replay timeline) -- this
                            // component only renders joined/left bubbles, so dropping
                            // it here avoids it falling through to the "left" default
                            // in SystemEventItem with the raw LiveKit identity as name.
                            continue;
                        }
                    } catch {}
                    const { text: parsedContent, attachment } = parseAttachmentContent(m.content);
                    chatMsgs.push({
                        id: m.id,
                        senderId: m.senderId,
                        senderName: m.senderName || "Unknown",
                        senderRole: (m.senderRole || "").toUpperCase(),
                        content: parsedContent,
                        attachment,
                        timestamp: new Date(m.timestamp).getTime(),
                    });
                }
                setMessages(chatMsgs);
                setSystemEvents((prev) => {
                    const existingIds = new Set(prev.map((e) => e.id));
                    return [
                        ...prev,
                        ...sysEvents.filter((e) => !existingIds.has(e.id)),
                    ];
                });
                setPollLogEvents((prev) => {
                    const existingIds = new Set(prev.map((e) => e.id));
                    return [
                        ...prev,
                        ...pollEvents.filter((e) => !existingIds.has(e.id)),
                    ];
                });
                return;
            }

            if (payload.event === "join_consent_request") {
                // Only the teacher gets the Allow/Deny prompt -- a student
                // with this same component mounted never sees it (they
                // aren't the one who can approve anything).
                if (localUserRole !== "TEACHER") return;
                setJoinRequests((prev) =>
                    prev.some((r) => r.requesterId === payload.requesterId)
                        ? prev
                        : [...prev, { requesterId: payload.requesterId, requesterName: payload.requesterName }],
                );
                return;
            }

            if (payload.event === "chat_message") {
                // A live poll-log broadcast rides on the same chat_message event
                // shape (see poll-handler.ts's handlePollCreate) with its actual
                // payload marshalled as JSON text in `content` - same `__system`
                // marker chat_history already used for join/leave, just also
                // reachable live now. Anything else that happens to look like
                // __system JSON is dropped rather than shown as raw text.
                let systemPayload: any = null;
                try {
                    const parsed = JSON.parse(payload.content);
                    if (parsed && parsed.__system) systemPayload = parsed;
                } catch {}
                if (systemPayload?.event === "poll") {
                    setPollLogEvents((prev) => {
                        if (prev.some((e) => e.id === payload.id)) return prev;
                        return [
                            ...prev,
                            {
                                id: payload.id || `poll-${Date.now()}`,
                                pollId: systemPayload.pollId,
                                questionText: systemPayload.questionText,
                                timestamp: new Date(payload.timestamp).getTime(),
                            },
                        ];
                    });
                    return;
                }
                if (systemPayload) return;

                const { text: liveContent, attachment: liveAttachment } = parseAttachmentContent(payload.content);
                let isNew = false;
                setMessages((prev) => {
                    if (prev.some((m) => m.id === payload.id)) return prev;
                    isNew = true;
                    return [
                        ...prev,
                        {
                            id: payload.id || `msg-${Date.now()}`,
                            senderId: payload.senderId,
                            senderName: payload.senderName || "Unknown",
                            senderRole: (
                                payload.senderRole || ""
                            ).toUpperCase(),
                            content: liveContent,
                            attachment: liveAttachment,
                            timestamp: new Date(payload.timestamp).getTime(),
                        },
                    ];
                });
                if (isNew) onNewMessage?.();
                return;
            }

            const RECORDING_EVENTS = [
                "class_ending",
                "recording_started",
                "recording_confirmed",
                "all_tracks_confirmed",
                "recording_incident",
            ];
            if (RECORDING_EVENTS.includes(payload.event)) {
                onRecordingEvent?.(payload);
            }

            const POLL_EVENTS = [
                "POLL_CREATED",
                "POLL_CLOSED",
                "POLL_SUBMIT_ACK",
                "POLL_YOUR_RESULT",
                "POLL_ERROR",
            ];
            if (payload.event === "POLL_CLOSED") {
                const pollId: string | undefined = payload.pollId ?? payload.poll?.id;
                const id = `pollres-${pollId ?? Date.now()}`;
                const q = pollLogRef.current.find((e) => e.pollId === pollId)?.questionText || payload.questionText || "";
                setPollResults((prev) =>
                    prev.some((r) => r.id === id)
                        ? prev
                        : [
                              ...prev,
                              {
                                  id,
                                  questionText: q,
                                  top: (payload.top10 || []).slice(0, 3).map((t: any) => ({ rank: t.rank, name: t.name })),
                                  totalSubmissions: payload.totalSubmissions ?? 0,
                                  timestamp: Date.now(),
                              },
                          ],
                );
            }
            if (POLL_EVENTS.includes(payload.event) || POLL_EVENTS.includes(payload.type)) {
                onPollEvent?.(payload);
            }
        },
        [onNewMessage, onRecordingEvent, onPollEvent],
    );

    useImperativeHandle(ref, () => ({
        sendPoll: (payload: Record<string, unknown>) => {
            if (wsRef.current?.readyState === WebSocket.OPEN) {
                wsRef.current.send(JSON.stringify(payload));
            }
        },
    }));

    useEffect(() => {
        if (!token || !classId || !sessionId) return;
        let isMounted = true;
        let ws: WebSocket | null = null;
        let pingInterval: any;
        let reconnectTimer: any;
        let attempt = 0;

        // Same class of bug as TeacherClassroom's dedicated relay socket -
        // this had no onclose/reconnect either, so a dropped connection
        // silently stopped chat send/receive for the rest of the class with
        // no user-visible signal, only recovering if something unrelated
        // happened to remount this effect. Exponential-backoff reconnect,
        // same pattern as useChat.tsx's inbox socket.
        const connect = () => {
            if (!isMounted) return;
            const wsBase = getWsBaseUrl();
            const wsUrl = `${wsBase}/classroom/stream?token=${token}&classId=${classId}${sessionId ? `&sessionId=${sessionId}` : ""}`;
            ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            ws.onopen = () => { attempt = 0; };

            ws.addEventListener("message", (event: MessageEvent) => {
                try {
                    handleWsMessage(JSON.parse(event.data));
                } catch {}
            });

            if (pingInterval) clearInterval(pingInterval);
            pingInterval = setInterval(() => {
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: "ping" }));
                }
            }, 20000);

            ws.onclose = () => {
                if (!isMounted) return;
                attempt++;
                const delay = Math.min(1000 * Math.pow(1.5, attempt), 30000);
                reconnectTimer = setTimeout(connect, delay);
            };
        };

        connect();

        if (!selfJoinedRef.current) {
            selfJoinedRef.current = true;
            setSystemEvents((prev) => [
                ...prev,
                {
                    id: `join-self-${localUserId || localIdentity}`,
                    type: "joined",
                    name:
                        userName || room.localParticipant.name || localIdentity,
                    timestamp: Date.now(),
                },
            ]);
        }

        return () => {
            isMounted = false;
            clearInterval(pingInterval);
            clearTimeout(reconnectTimer);
            ws?.close();
        };
    }, [token, classId, sessionId]);

    useEffect(() => {
        const onJoin = (p: any) => {
            setSystemEvents((prev) => [
                ...prev,
                {
                    id: `join-${p.identity}-${Date.now()}`,
                    type: "joined",
                    name: p.name || p.identity,
                    timestamp: Date.now(),
                },
            ]);
            playJoinLeaveSound(p.identity, "join");
        };
        const onLeave = (p: any) => {
            setSystemEvents((prev) => [
                ...prev,
                {
                    id: `leave-${p.identity}-${Date.now()}`,
                    type: "left",
                    name: p.name || p.identity,
                    timestamp: Date.now(),
                },
            ]);
            playJoinLeaveSound(p.identity, "leave");
        };
        room.on(RoomEvent.ParticipantConnected, onJoin);
        room.on(RoomEvent.ParticipantDisconnected, onLeave);
        return () => {
            room.off(RoomEvent.ParticipantConnected, onJoin);
            room.off(RoomEvent.ParticipantDisconnected, onLeave);
        };
    }, [room, playJoinLeaveSound]);

    const timeline = React.useMemo(() => {
        return [
            ...messages.map((m) => ({ kind: "message" as const, data: m })),
            ...systemEvents.map((e) => ({ kind: "system" as const, data: e })),
            ...pollLogEvents.map((e) => ({ kind: "poll" as const, data: e })),
            ...pollResults.map((e) => ({ kind: "pollResult" as const, data: e })),
        ].sort((a, b) => a.data.timestamp - b.data.timestamp);
    }, [messages, systemEvents, pollLogEvents, pollResults]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [timeline.length]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = ""; // allow re-picking the same file later
        if (!file) return;
        setAttachError(null);
        const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
        if (!ATTACHMENT_ACCEPT.includes(ext)) {
            setAttachError("Unsupported file type. Allowed: PDF, DOC/DOCX, PNG, JPG, WEBP, GIF.");
            return;
        }
        if (file.size > ATTACHMENT_MAX_BYTES) {
            setAttachError("File is too large (max 20MB).");
            return;
        }
        setPendingFile(file);
    };

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        const text = input.trim();
        if ((!text && !pendingFile) || !wsRef.current || wsRef.current.readyState !== 1) return;

        let attachment: { path: string; fileName: string; fileType: string; fileSize: number } | undefined;
        if (pendingFile) {
            setUploading(true);
            try {
                const urlRes = await fetch(`${getApiBaseUrl()}/chat/attachments/upload-url/${classId}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ fileName: pendingFile.name, fileType: pendingFile.type }),
                });
                const urlData = await urlRes.json();
                if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
                const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: pendingFile });
                if (!uploadRes.ok) throw new Error("Failed to upload file");
                attachment = { path: urlData.path, fileName: pendingFile.name, fileType: pendingFile.type, fileSize: pendingFile.size };
            } catch (err: any) {
                setUploading(false);
                setAttachError(err.message || "Failed to upload attachment");
                return;
            }
            setUploading(false);
        }

        setInput("");
        setPendingFile(null);

        // No optimistic local add - the server broadcasts every chat_message
        // back to the sender too (same as every other participant), and
        // handleWsMessage's dedup-by-id can't match a client-made "local-*" id
        // against the server's real id. Adding it here as well as receiving it
        // back from the WS is exactly what showed the sender's own message
        // twice while everyone else only ever saw it once.
        wsRef.current.send(JSON.stringify({ text, attachment, timestamp: Date.now() }));
    };

    const respondJoinRequest = React.useCallback((requesterId: string, decision: "approved" | "denied") => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({
                type: "JOIN_CONSENT_RESPONSE",
                requesterId,
                decision,
            }));
        }
        setJoinRequests((prev) => prev.filter((r) => r.requesterId !== requesterId));
    }, []);

    const formatTime = React.useCallback(
        (ts: number) =>
            new Date(ts).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
            }),
        [],
    );

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                height: "100%",
                width: "100%",
                overflow: "hidden",
                position: "relative",
            }}
        >
            {joinRequests.length > 0 && (
                <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-[320px] max-w-[calc(100vw-2rem)]">
                    {joinRequests.map((r) => (
                        <div
                            key={r.requesterId}
                            className="flex items-start gap-3 rounded-xl border border-black/5 bg-white shadow-lg p-3.5"
                        >
                            <div className="shrink-0 flex items-center justify-center rounded-lg w-8 h-8 text-white" style={{ backgroundColor: "#11224E" }}>
                                <IconDoorEnter size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-semibold text-[#11224E]">{r.requesterName} wants to join</div>
                                <div className="flex items-center gap-2 mt-1.5">
                                    <button
                                        type="button"
                                        onClick={() => respondJoinRequest(r.requesterId, "approved")}
                                        className="text-xs font-semibold rounded-md px-2.5 py-1"
                                        style={{ backgroundColor: "#059669", color: "#fff" }}
                                    >
                                        Allow
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => respondJoinRequest(r.requesterId, "denied")}
                                        className="text-xs font-semibold rounded-md px-2.5 py-1 text-room-fg"
                                        style={{ backgroundColor: "#DC2626" }}
                                    >
                                        Deny
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
            <div
                style={{
                    flex: "1 1 0%",
                    overflowY: "auto",
                    padding: "12px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "8px",
                    minHeight: 0,
                }}
            >
                {timeline.length === 0 && (
                    <div
                        style={{
                            textAlign: "center",
                            color: "#94a3b8",
                            fontSize: "13px",
                            marginTop: "2rem",
                        }}
                    >
                        No messages yet. Start the conversation!
                    </div>
                )}
                {timeline.map((item) => {
                    if (item.kind === "system") {
                        return (
                            <SystemEventItem
                                key={item.data.id}
                                ev={item.data}
                                formatTime={formatTime}
                            />
                        );
                    }
                    if (item.kind === "pollResult") {
                        return <PollResultItem key={item.data.id} ev={item.data} formatTime={formatTime} />;
                    }
                    if (item.kind === "poll") {
                        return (
                            <PollLogItem
                                key={item.data.id}
                                ev={item.data}
                                formatTime={formatTime}
                                onShowResults={onShowPollResults}
                            />
                        );
                    }
                    const msg = item.data;
                    const isLocal =
                        msg.senderId === localUserId &&
                        (!localUserRole ||
                            !msg.senderRole ||
                            msg.senderRole === localUserRole);
                    return (
                        <ChatMessageItem
                            key={msg.id}
                            msg={msg}
                            isLocal={isLocal}
                            formatTime={formatTime}
                        />
                    );
                })}
                <div ref={bottomRef} />
            </div>

            {(pendingFile || attachError) && (
                <div
                    style={{
                        flexShrink: 0,
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "6px 12px",
                        borderTop: "1px solid var(--chat-border, #e2e8f0)",
                        fontSize: "12px",
                    }}
                >
                    {attachError ? (
                        <span style={{ color: "#dc2626", flex: 1 }}>{attachError}</span>
                    ) : pendingFile ? (
                        <>
                            <AttachmentIcon fileType={pendingFile.type} size={16} />
                            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600 }}>
                                {pendingFile.name}
                            </span>
                            <span style={{ color: "#94a3b8" }}>{formatFileSize(pendingFile.size)}</span>
                            <button
                                type="button"
                                onClick={() => setPendingFile(null)}
                                style={{ border: "none", background: "transparent", cursor: "pointer", color: "#94a3b8", display: "flex" }}
                            >
                                <Close size={14} />
                            </button>
                        </>
                    ) : null}
                </div>
            )}

            <form
                onSubmit={handleSend}
                style={{
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 12px",
                    borderTop: (pendingFile || attachError) ? "none" : "1px solid var(--chat-border, #e2e8f0)",
                    background: "transparent",
                    boxSizing: "border-box",
                    width: "100%",
                }}
            >
                <input
                    ref={fileInputRef}
                    type="file"
                    accept={ATTACHMENT_ACCEPT}
                    onChange={handleFileSelect}
                    style={{ display: "none" }}
                />
                <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach a file"
                    style={{
                        flexShrink: 0,
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        background: "transparent",
                        border: "1px solid var(--chat-border, #e2e8f0)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: "pointer",
                        color: "var(--foreground)",
                    }}
                >
                    <Paperclip size={16} />
                </button>
                <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Type a message..."
                    style={{
                        flex: "1 1 auto",
                        minWidth: 0,
                        padding: "8px 12px",
                        borderRadius: "999px",
                        border: "1px solid var(--chat-border, #e2e8f0)",
                        background: "var(--chat-input-bg, #f8fafc)",
                        color: "var(--foreground)",
                        fontSize: "13.5px",
                        outline: "none",
                        boxSizing: "border-box",
                    }}
                />
                <button
                    type="submit"
                    disabled={(!input.trim() && !pendingFile) || uploading}
                    style={{
                        flexShrink: 0,
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        background: (input.trim() || pendingFile) ? "var(--chat-accent, #F87B1B)" : "var(--chat-border, #e2e8f0)",
                        border: "none",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: (input.trim() || pendingFile) ? "pointer" : "not-allowed",
                        transition: "background 0.2s",
                    }}
                >
                    {uploading ? (
                        <Spinner size={15} className="text-room-muted" />
                    ) : (
                        <Send
                            size={15}
                            color={(input.trim() || pendingFile) ? "#ffffff" : "#94a3b8"}
                        />
                    )}
                </button>
            </form>
        </div>
    );
});

export default ClassroomChat;
