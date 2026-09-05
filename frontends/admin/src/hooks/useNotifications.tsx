import React, {
    createContext,
    useContext,
    useState,
    useEffect,
    useRef,
    useCallback,
} from "react";
import { supabase, getApiBaseUrl } from "@/lib/portal";
import { notifications as showNotification } from "@mantine/notifications";
import { IconBell } from "@tabler/icons-react";
import { mutate as globalMutate } from "swr";

export interface Notification {
    id: string;
    category: string;
    type: string;
    title: string;
    message: string;
    read: boolean;
    metadata?: Record<string, any>;
    createdAt: string;
}

interface NotificationContextValue {
    notifications: Notification[];
    unreadCount: number;
    loading: boolean;
    markRead: (id: string) => Promise<void>;
    markAllRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | null>(
    null,
);

export function NotificationProvider({
    children,
}: {
    children: React.ReactNode;
}) {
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
        0;
        return () => subscription.unsubscribe();
    }, []);

    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const wsRef = useRef<WebSocket | null>(null);
    const seenNotificationIds = useRef<Set<string>>(new Set());

    const fetchNotifications = useCallback(async () => {
        if (!token) return;
        try {
            const res = await fetch(getApiBaseUrl() + "/notifications", {
                headers: { Authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (data.success) {
                const parsedNotifications = data.notifications
                    .map((n: any) => ({
                        ...n,
                        metadata:
                            typeof n.metadata === "string"
                                ? JSON.parse(n.metadata)
                                : n.metadata,
                    }))
                    .filter(
                        (n: any) =>
                            n.category !== "CHAT" && n.category !== "CLASS",
                    );
                setNotifications(parsedNotifications);
            }
        } catch (e) {
            console.error("Failed to fetch notifications", e);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    // Connect to WebSocket stream for real-time notifications
    useEffect(() => {
        if (!token || !session) return;

        let ws: WebSocket | any;
        let reconnectTimer: any;
        let pingIntervalTimer: any;
        let attempt = 0;
        let isMounted = true;

        const connect = () => {
            const wsUrl = `${getApiBaseUrl().replace(/^http/, "ws")}/notifications/stream?token=${token}`;

            ws = new WebSocket(wsUrl);
            wsRef.current = ws;

            if (pingIntervalTimer) clearInterval(pingIntervalTimer);
            pingIntervalTimer = setInterval(() => {
                if (ws && ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ type: "ping" }));
                }
            }, 20000);

            ws.onopen = () => {
                if (isMounted) attempt = 0;
            };

            ws.onclose = async () => {
                if (!isMounted) return;

                attempt++;

                try {
                    // Force a real refresh (not a cached getSession() read) --
                    // GoTrueClient's background auto-refresh pauses while the
                    // tab is backgrounded, so a reconnect after the tab sat
                    // hidden past token TTL would otherwise retry with a
                    // token already known to be stale, fail, and back off
                    // repeatedly until refocus. Await it so we don't start a
                    // race-condition reconnect timer.
                    const { data } = await supabase.refreshSession();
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
                    if (payload.type === "notification") {
                        // For Admin, ignore all CHAT and CLASS notifications
                        if (
                            payload.notification.category === "CHAT" ||
                            payload.notification.category === "CLASS"
                        ) {
                            return;
                        }

                        // Dedup via a ref (not the state updater) — calling
                        // showNotification.show() from inside a setState
                        // updater triggers Mantine's own state update while
                        // React is still processing this one, which React
                        // reports as "Cannot update a component while
                        // rendering a different component".
                        if (seenNotificationIds.current.has(payload.notification.id)) {
                            return;
                        }
                        seenNotificationIds.current.add(payload.notification.id);

                        showNotification.show({
                            title: payload.notification.title,
                            message: payload.notification.message,
                            icon: <IconBell size={16} />,
                            color: "ocean",
                            autoClose: 6000,
                        });

                        setNotifications((prev) => [payload.notification, ...prev]);

                        // A notification arriving doesn't mean the data it
                        // refers to is in the page's SWR cache yet — force-
                        // revalidate everything so whatever page the user
                        // lands on next has fresh data. See host/learn's
                        // useNotifications.tsx for the full rationale.
                        globalMutate(() => true);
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
            clearInterval(pingIntervalTimer);
            if (ws) ws.close();
        };
    }, [token, session]);

    const markRead = async (id: string) => {
        if (!token) return;
        try {
            await fetch(getApiBaseUrl() + `/notifications/${id}/read`, {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}` },
            });
            setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
            );
        } catch (e) {
            console.error("Failed to mark read", e);
        }
    };

    const markAllRead = async () => {
        if (!token) return;
        try {
            await fetch(getApiBaseUrl() + `/notifications/read-all`, {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}` },
            });
            setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        } catch (e) {
            console.error("Failed to mark all read", e);
        }
    };

    const value = {
        notifications,
        unreadCount: notifications.filter((n) => !n.read).length,
        loading,
        markRead,
        markAllRead,
    };

    return (
        <NotificationContext.Provider value={value}>
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotifications() {
    const context = useContext(NotificationContext);
    if (!context) {
        throw new Error(
            "useNotifications must be used within a NotificationProvider",
        );
    }
    return context;
}
