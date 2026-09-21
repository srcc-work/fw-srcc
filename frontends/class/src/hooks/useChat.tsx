import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useRef,
    useCallback,
} from "react";
import { useNotifications as useToastNotifications } from "@/lib/toast";
import { supabase, getApiBaseUrl, getWsBaseUrl } from "@/lib/portal";
export interface ChatAttachment {
    url: string;
    fileName: string;
    fileType: string;
    fileSize: number;
}

export interface Message {
    id: string;
    content: string;
    attachment?: ChatAttachment;
    senderId: string;
    senderName: string;
    isAdmin?: boolean;
    createdAt: string;
}

// Attachment messages store their real payload as JSON in `content` (server
// already signs a fresh short-lived `url` in - see chat-controllers.ts's
// signAttachmentContent) - parse it back out once here so every call site
// (loadMessages, the live WS handler, and sendMessage's own echo) agrees.
function parseAttachmentContent(raw: any): { content: string; attachment?: ChatAttachment } {
    try {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (parsed && parsed.__attachment) {
            return {
                content: parsed.text || "",
                attachment: { url: parsed.url, fileName: parsed.fileName, fileType: parsed.fileType, fileSize: parsed.fileSize },
            };
        }
    } catch {}
    return { content: raw };
}

function withParsedContent<T extends { content: string }>(m: T): T {
    const { content, attachment } = parseAttachmentContent(m.content);
    return { ...m, content, attachment };
}

export interface Conversation {
    id: string;
    type: "DIRECT" | "COURSE_GROUP";
    title: string;
    avatarUrl?: string;
    isAdminCounterpart?: boolean;
    counterpartRole?: "ADMIN" | "TEACHER" | "STUDENT" | null;
    lastMessage?: Message;
    unreadCount: number;
    participants: any[];
    updatedAt: string;
}

interface ChatContextValue {
    conversations: Conversation[];
    activeConversationId: string | null;
    setActiveConversationId: (id: string | null) => void;
    messages: Message[];
    loading: boolean;
    wsConnected: boolean;
    sendMessage: (conversationId: string, content: string, attachment?: { path: string; fileName: string; fileType: string; fileSize: number }) => Promise<void>;
    searchUsers: (q: string) => Promise<any[]>;
    startDirectMessage: (userId: string) => Promise<string | null>;
    loadMessages: (
        conversationId: string,
        offset?: number,
        count?: number,
    ) => Promise<number>;
    fetchConversations: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: React.ReactNode }) {
    const mantineNotifications = useToastNotifications();
    const [session, setSession] = useState<any>(null);
    const [token, setToken] = useState<string | null>(null);

    useEffect(() => {
        supabase.getSession().then(({ data }) => {
            setSession(data.session);
            setToken(data.session?.access_token || null);
        });

        const {
            data: { subscription },
        } = supabase.onAuthStateChange((_event, session) => {
            setSession(session);
            setToken(session?.access_token || null);
        });

        return () => subscription.unsubscribe();
    }, []);

    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [activeConversationIdState, setActiveConversationIdState] = useState<
        string | null
    >(null);
    const [messages, setMessages] = useState<Record<string, Message[]>>({});

    const activeConversationId = activeConversationIdState;
    const setActiveConversationId = useCallback((id: string | null) => {
        setActiveConversationIdState(id);
        if (typeof window !== "undefined") {
            if (id) sessionStorage.setItem("active_chat_conv", id);
            else sessionStorage.removeItem("active_chat_conv");
        }
    }, []);
    const [loading, setLoading] = useState(true);
    const [wsConnected, setWsConnected] = useState(false);
    const wsRef = useRef<WebSocket | null>(null);
    const activeConversationIdRef = useRef(activeConversationId);

    useEffect(() => {
        activeConversationIdRef.current = activeConversationId;
    }, [activeConversationId]);

    const fetchConversations = useCallback(async () => {
        if (!token) return;
        try {
            const res = await fetch(getApiBaseUrl() + "/inbox/conversations", {
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (data.success) {
                setConversations(data.conversations);
            }
        } catch (e) {
            console.error("Failed to fetch conversations", e);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchConversations();
    }, [fetchConversations]);

    // Connect to WebSocket stream for DMs
    useEffect(() => {
        if (!token) return;

        let ws: WebSocket | any;
        let reconnectTimer: any;
        let pingIntervalTimer: any;
        let attempt = 0;
        let isMounted = true;

        const connect = () => {
            const wsUrl = `${getWsBaseUrl()}/inbox/stream?token=${token}`;

            ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            if (pingIntervalTimer) clearInterval(pingIntervalTimer);
            pingIntervalTimer = setInterval(() => {
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: "ping" }));
                }
            }, 20000);

            ws.onopen = () => {
                if (isMounted) {
                    setWsConnected(true);
                    attempt = 0;
                }
            };

            ws.onclose = async () => {
                if (!isMounted) return;
                setWsConnected(false);
                attempt++;

                try {
                    // Await the session check so we don't start a race condition reconnect timer
                    const { data } = await supabase.getSession();
                    // If the token changed, the state update will unmount this hook and restart cleanly.
                    // We don't want to create a duplicate socket while that state update is pending!
                    if (
                        data?.session?.access_token &&
                        data.session.access_token !== token
                    ) {
                        return; // Exit early, let React re-render
                    }
                } catch (e) {}

                if (!isMounted) return;
                const delay = Math.min(1000 * Math.pow(1.5, attempt), 30000);
                reconnectTimer = setTimeout(connect, delay);
            };

            ws.onmessage = (event: any) => {
                try {
                    const payload = JSON.parse(event.data);
                    if (payload.type === "chat_message") {
                        const msg = withParsedContent(payload.message);
                        const convId = payload.conversationId;

                        if (activeConversationIdRef.current === convId) {
                            markRead(convId);
                        }

                        setMessages((prev) => {
                            const existing = prev[convId] || [];
                            // Check if already exists to avoid dupes
                            if (existing.some((m) => m.id === msg.id))
                                return prev;
                            return { ...prev, [convId]: [...existing, msg] };
                        });

                        // Update conversation list with latest message
                        setConversations((prev) => {
                            const idx = prev.findIndex((c) => c.id === convId);
                            if (idx === -1) {
                                fetchConversations(); // if new conv, fetch it
                                return prev;
                            }
                            const updated = [...prev];
                            updated[idx] = {
                                ...updated[idx],
                                lastMessage: msg,
                                updatedAt: msg.createdAt,
                                unreadCount:
                                    activeConversationIdRef.current === convId
                                        ? 0
                                        : updated[idx].unreadCount + 1,
                            };
                            return updated.sort(
                                (a, b) =>
                                    new Date(b.updatedAt).getTime() -
                                    new Date(a.updatedAt).getTime(),
                            );
                        });
                    }
                } catch (e) {
                    console.error("WS parse error:", e);
                }
            };
        };

        connect();

        return () => {
            isMounted = false;
            clearTimeout(reconnectTimer);
            if (ws) ws.close();
        };
    }, [token, fetchConversations]);

    useEffect(() => {
        const handleMarkedRead = (e: any) => {
            const convId = e.detail.conversationId;
            setConversations((prev) =>
                prev.map((c) =>
                    c.id === convId ? { ...c, unreadCount: 0 } : c,
                ),
            );
        };
        if (typeof window !== "undefined") {
            window.addEventListener("chat_marked_read", handleMarkedRead);
            return () =>
                window.removeEventListener(
                    "chat_marked_read",
                    handleMarkedRead,
                );
        }
    }, []);

    const loadMessages = async (
        conversationId: string,
        offset: number = 0,
        count: number = 50,
    ) => {
        if (!token) return 0;
        try {
            const url =
                getApiBaseUrl() +
                `/inbox/conversations/${conversationId}/messages?offset=${offset}&count=${count}`;
            const res = await fetch(url, {
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (data.success) {
                const parsedMessages = data.messages.map(withParsedContent);
                setMessages((prev) => {
                    if (offset > 0) {
                        const existing = prev[conversationId] || [];
                        const newMsgs = parsedMessages.filter(
                            (nm: any) => !existing.some((m) => m.id === nm.id),
                        );
                        return {
                            ...prev,
                            [conversationId]: [...newMsgs, ...existing],
                        };
                    }
                    return { ...prev, [conversationId]: parsedMessages };
                });
                return data.messages.length;
            }
        } catch (e) {
            console.error("Failed to load messages", e);
        }
        return 0;
    };

    const sendMessage = async (
        conversationId: string,
        content: string,
        attachment?: { path: string; fileName: string; fileType: string; fileSize: number },
    ) => {
        if (!token) return;
        try {
            const res = await fetch(
                getApiBaseUrl() +
                    `/inbox/conversations/${conversationId}/messages`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ content, attachment }),
                },
            );
            const data = await res.json();
            if (data.success) {
                // Assume WS will broadcast it back to us, or we eagerly append:
                const msg = withParsedContent(data.message);
                setMessages((prev) => {
                    const existing = prev[conversationId] || [];
                    if (existing.some((m) => m.id === msg.id)) return prev;
                    return { ...prev, [conversationId]: [...existing, msg] };
                });
                setConversations((prev) => {
                    const idx = prev.findIndex((c) => c.id === conversationId);
                    if (idx === -1) return prev;
                    const updated = [...prev];
                    updated[idx] = {
                        ...updated[idx],
                        lastMessage: msg,
                        updatedAt: msg.createdAt,
                    };
                    return updated.sort(
                        (a, b) =>
                            new Date(b.updatedAt).getTime() -
                            new Date(a.updatedAt).getTime(),
                    );
                });
            }
        } catch (e) {
            console.error("Failed to send message", e);
        }
    };

    const markRead = async (conversationId: string) => {
        if (!token) return;
        try {
            await fetch(
                getApiBaseUrl() + `/inbox/conversations/${conversationId}/read`,
                {
                    method: "PUT",
                    headers: { Authorization: `Bearer ${token}` },
                },
            );
            setConversations((prev) =>
                prev.map((c) =>
                    c.id === conversationId ? { ...c, unreadCount: 0 } : c,
                ),
            );
            if (typeof window !== "undefined") {
                window.dispatchEvent(
                    new CustomEvent("chat_marked_read", {
                        detail: { conversationId },
                    }),
                );
            }
        } catch (e) {
            console.error("Failed to mark read", e);
        }
    };

    useEffect(() => {
        if (activeConversationId) {
            loadMessages(activeConversationId);
            markRead(activeConversationId);
        }
    }, [activeConversationId]);

    const searchUsers = async (q: string) => {
        // No client-side length gate - the backend (chat-controllers.ts
        // searchUsers) is deliberately built to always return the "Message
        // Admin" support entry for a short/empty `q` (and only that entry),
        // so support stays reachable before the user types anything. Gating
        // here on length < 2 skipped the request entirely and made that
        // entry never appear until 2+ characters were typed.
        if (!token) return [];
        try {
            const res = await fetch(
                getApiBaseUrl() +
                    `/inbox/users/search?q=${encodeURIComponent(q)}`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                },
            );
            const data = await res.json();
            return data.success ? data.users : [];
        } catch (e) {
            return [];
        }
    };

    const startDirectMessage = async (userId: string) => {
        if (!token) return null;
        try {
            const res = await fetch(getApiBaseUrl() + `/inbox/conversations`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    type: "DIRECT",
                    participantIds: [userId],
                }),
            });
            const data = await res.json();
            if (data.success) {
                await fetchConversations();
                setActiveConversationId(data.conversationId);
                return data.conversationId;
            } else {
                mantineNotifications.show({
                    title: "Cannot Start Conversation",
                    message:
                        data.error ||
                        "You do not have permission to message this user.",
                    color: "red",
                });
            }
        } catch (e) {
            console.error("Failed to start DM", e);
            mantineNotifications.show({
                title: "Error",
                message:
                    "A network error occurred while trying to start the conversation.",
                color: "red",
            });
        }
        return null;
    };

    const value = {
        conversations,
        activeConversationId,
        setActiveConversationId,
        messages: activeConversationId
            ? messages[activeConversationId] || []
            : [],
        loading,
        wsConnected,
        sendMessage,
        searchUsers,
        startDirectMessage,
        loadMessages,
        fetchConversations,
    };

    return (
        <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
    );
}

export function useChat() {
    const context = useContext(ChatContext);
    if (!context) {
        throw new Error("useChat must be used within a ChatProvider");
    }
    return context;
}
