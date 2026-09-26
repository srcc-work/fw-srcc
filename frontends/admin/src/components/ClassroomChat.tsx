"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRoomContext } from "@livekit/components-react";
import { RoomEvent } from "livekit-client";
import { Send1 } from "@tailgrids/icons";
import { getWsBaseUrl } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
const Send = (p: any) => <Send1 {...p} />;

interface ClassroomChatProps {
    token?: string;
    classId?: string;
    userId?: string;
    userRole?: string;
    userName?: string;
    sessionId?: string | null;
    onNewMessage?: () => void;
    onRecordingEvent?: (payload: any) => void; // class_ending | recording_confirmed | all_tracks_confirmed | recording_incident
    onPollEvent?: (payload: any) => void; // POLL_CREATED | POLL_CLOSED (admin observer never submits, no own-rank chip)
    // Admin's silent-observer view passes this - an observer shouldn't be
    // able to inject messages into the live class chat, so the input is
    // hidden entirely rather than just visually discouraged.
    readOnly?: boolean;
}

interface ChatMessage {
    id: string;
    senderId: string;
    senderName: string;
    senderRole: string;
    content: string;
    timestamp: number;
}

interface SystemEvent {
    id: string;
    type: "joined" | "left";
    name: string;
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
    | { kind: "system"; data: SystemEvent };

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
                        {msg.senderName} <span style={{ fontFamily: "monospace", fontWeight: 400, opacity: 0.7 }}>[{shortId(msg.senderId)}]</span>
                    </span>
                )}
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

export default function ClassroomChat({
    token,
    classId,
    userId,
    userRole,
    userName,
    sessionId,
    onNewMessage,
    onRecordingEvent,
    onPollEvent,
    readOnly,
}: ClassroomChatProps = {}) {
    const room = useRoomContext();
    const [input, setInput] = useState("");
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [systemEvents, setSystemEvents] = useState<SystemEvent[]>([]);
    const [pollResults, setPollResults] = useState<PollResultCard[]>([]);
    const bottomRef = useRef<HTMLDivElement>(null);
    const wsRef = useRef<WebSocket | null>(null);
    const selfJoinedRef = useRef(false);
    // Per-identity cooldown so a flaky connection flapping in/out doesn't
    // turn into a rapid dinging alarm -- one chime per identity per window.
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

                for (const m of payload.messages) {
                    try {
                        const parsed = JSON.parse(m.content);
                        if (parsed.__system) {
                            if (parsed.event === "joined" || parsed.event === "left") {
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
                    chatMsgs.push({
                        id: m.id,
                        senderId: m.senderId,
                        senderName: m.senderName || "Unknown",
                        senderRole: (m.senderRole || "").toUpperCase(),
                        content: m.content,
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
                return;
            }

            if (payload.event === "chat_message") {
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
                            content: payload.content,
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

            if (payload.event === "POLL_CLOSED") {
                const pollId: string | undefined = payload.pollId ?? payload.poll?.id;
                const id = `pollres-${pollId ?? Date.now()}`;
                setPollResults((prev) =>
                    prev.some((r) => r.id === id)
                        ? prev
                        : [
                              ...prev,
                              {
                                  id,
                                  questionText: payload.questionText || "",
                                  top: (payload.top10 || []).slice(0, 3).map((t: any) => ({ rank: t.rank, name: t.name })),
                                  totalSubmissions: payload.totalSubmissions ?? 0,
                                  timestamp: Date.now(),
                              },
                          ],
                );
            }
            const POLL_EVENTS = ["POLL_CREATED", "POLL_CLOSED"];
            if (POLL_EVENTS.includes(payload.event)) {
                onPollEvent?.(payload);
            }
        },
        [onNewMessage, onRecordingEvent, onPollEvent],
    );

    useEffect(() => {
        if (!token || !classId || !sessionId) return;
        let isMounted = true;
        let ws: WebSocket | null = null;
        let pingInterval: any;
        let reconnectTimer: any;
        let attempt = 0;

        // A dropped connection here silently stopped chat send/receive for
        // the rest of the class with no user-visible signal, only recovering
        // if something unrelated happened to remount this effect - no
        // onclose/reconnect at all previously. Exponential-backoff
        // reconnect, same pattern as useChat.tsx's inbox socket.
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
            ...pollResults.map((e) => ({ kind: "pollResult" as const, data: e })),
        ].sort((a, b) => a.data.timestamp - b.data.timestamp);
    }, [messages, systemEvents, pollResults]);

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [timeline.length]);

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        const text = input.trim();
        if (!text || !wsRef.current || wsRef.current.readyState !== 1) return;
        setInput("");

        // No optimistic local add - the server broadcasts every chat_message
        // back to the sender too (same as every other participant), and
        // handleWsMessage's dedup-by-id can't match a client-made "local-*" id
        // against the server's real id. Adding it here as well as receiving it
        // back from the WS is exactly what showed the sender's own message
        // twice while everyone else only ever saw it once.
        wsRef.current.send(JSON.stringify({ text, timestamp: Date.now() }));
    };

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
            }}
        >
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
                    if (item.kind === "pollResult") {
                        const ev = item.data;
                        return (
                            <div key={ev.id} className="my-1 flex justify-center">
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
                                        {ev.totalSubmissions} {ev.totalSubmissions === 1 ? "answer" : "answers"}
                                    </p>
                                </div>
                            </div>
                        );
                    }
                    if (item.kind === "system") {
                        return (
                            <SystemEventItem
                                key={item.data.id}
                                ev={item.data}
                                formatTime={formatTime}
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

            {readOnly ? (
                <div
                    style={{
                        flexShrink: 0,
                        padding: "10px 12px",
                        borderTop: "1px solid var(--chat-border, #e2e8f0)",
                        textAlign: "center",
                    }}
                >
                    <span style={{ fontSize: "11px", color: "var(--text-muted, #64748b)" }}>
                        Viewing only - chat is read-only for observers
                    </span>
                </div>
            ) : (
            <form
                onSubmit={handleSend}
                style={{
                    flexShrink: 0,
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px 12px",
                    borderTop: "1px solid var(--chat-border, #e2e8f0)",
                    background: "transparent",
                    boxSizing: "border-box",
                    width: "100%",
                }}
            >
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
                    disabled={!input.trim()}
                    style={{
                        flexShrink: 0,
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        background: input.trim() ? "var(--chat-accent, #F87B1B)" : "var(--chat-border, #e2e8f0)",
                        border: "none",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        cursor: input.trim() ? "pointer" : "not-allowed",
                        transition: "background 0.2s",
                    }}
                >
                    <Send
                        size={15}
                        color={input.trim() ? "#ffffff" : "#94a3b8"}
                    />
                </button>
            </form>
            )}
        </div>
    );
}
