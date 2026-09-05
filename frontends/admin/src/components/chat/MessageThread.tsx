import React, { useRef, useEffect, useState, useLayoutEffect } from "react";
import { Message, Conversation } from "../../hooks/useChat";
import { supabase } from "@/lib/portal";
import { IconSend, IconLoader2, IconUsers, IconUser, IconFileTypePdf, IconFileTypeDoc, IconPhoto } from "@tabler/icons-react";
import { shortId } from "@/lib/shortId";

function AttachmentIcon({ fileType, size = 20 }: { fileType: string; size?: number }) {
    if (fileType === "application/pdf") return <IconFileTypePdf size={size} />;
    if (fileType.startsWith("image/")) return <IconPhoto size={size} />;
    return <IconFileTypeDoc size={size} />;
}

function formatFileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function dayLabel(iso: string): string {
    const d = new Date(iso);
    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    const sameDay = (a: Date, b: Date) =>
        a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(d, today)) return "Today";
    if (sameDay(d, yesterday)) return "Yesterday";
    return d.toLocaleDateString([], { month: "long", day: "numeric", year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined });
}

interface Props {
    conversation: Conversation | null;
    messages: Message[];
    onSendMessage: (text: string) => Promise<void>;
    onLoadMore?: () => Promise<number>;
    loading?: boolean;
}

export function MessageThread({
    conversation,
    messages,
    onSendMessage,
    onLoadMore,
    loading,
}: Props) {
    const [session, setSession] = useState<any>(null);

    useEffect(() => {
        supabase.getSession().then(({ data }) => setSession(data.session));
    }, []);
    const [input, setInput] = useState("");
    const [sending, setSending] = useState(false);
    const endRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);

    // When conversation changes, reset hasMore
    useEffect(() => {
        setHasMore(true);
    }, [conversation?.id]);

    useEffect(() => {
        // Only scroll to bottom if we are near the bottom, or if sending a new message
        // Simplification: scroll to bottom on initial load
        if (!loadingMore && scrollRef.current) {
            const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
            // Auto-scroll if we are close to bottom or it's a small list
            if (
                scrollHeight - scrollTop - clientHeight < 100 ||
                messages.length < 50
            ) {
                endRef.current?.scrollIntoView({ behavior: "smooth" });
            }
        }
    }, [messages, loadingMore]);

    const previousScrollHeightRef = useRef<number>(0);
    const isFetchingMoreRef = useRef<boolean>(false);

    const handleScroll = async () => {
        if (!scrollRef.current || !onLoadMore || loadingMore || !hasMore)
            return;

        // Trigger load more when within 5px of the top to be safe
        if (scrollRef.current.scrollTop < 5) {
            setLoadingMore(true);
            isFetchingMoreRef.current = true;
            previousScrollHeightRef.current = scrollRef.current.scrollHeight;

            const count = await onLoadMore();
            if (count === 0 || count < 50) {
                setHasMore(false);
            }
            setLoadingMore(false);
        }
    };

    // Adjust scroll position synchronously after messages render
    useLayoutEffect(() => {
        if (isFetchingMoreRef.current && scrollRef.current) {
            const newScrollHeight = scrollRef.current.scrollHeight;
            scrollRef.current.scrollTop =
                newScrollHeight - previousScrollHeightRef.current;
            isFetchingMoreRef.current = false;
        }
    }, [messages]);

    const handleSend = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!input.trim() || sending) return;

        setSending(true);
        await onSendMessage(input.trim());
        setInput("");
        setSending(false);
    };

    if (!conversation) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center p-8 bg-[var(--surface)]/20">
                <div className="w-16 h-16 rounded-2xl bg-[var(--surface)] flex items-center justify-center text-[var(--text-muted)] mb-4">
                    <IconSend size={32} />
                </div>
                <h2 className="text-xl font-medium text-[var(--text-muted)]">
                    Select a conversation to start messaging
                </h2>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col bg-[var(--surface)]/20 h-full relative min-h-0">
            {/* Header */}
            <div className="flex items-center gap-3 px-6 py-3 border-b border-[var(--border)]/80 bg-[var(--surface-card)] shrink-0">
                <div className="w-9 h-9 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden shrink-0">
                    {conversation.avatarUrl ? (
                        <img src={conversation.avatarUrl} alt={conversation.title} className="w-full h-full object-cover" />
                    ) : conversation.type === "COURSE_GROUP" ? (
                        <IconUsers size={18} className="text-[var(--text-muted)]" />
                    ) : (
                        <IconUser size={18} className="text-[var(--text-muted)]" />
                    )}
                </div>
                <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">{conversation.title}</h3>
                </div>
            </div>

            {/* Messages */}
            <div
                ref={scrollRef}
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto p-6 space-y-4"
            >
                {loadingMore && (
                    <div className="flex justify-center py-2">
                        <IconLoader2
                            className="animate-spin text-[var(--text-muted)]"
                            size={20}
                        />
                    </div>
                )}
                {loading ? (
                    <div className="flex items-center justify-center h-full text-sky-500">
                        <IconLoader2 className="animate-spin" size={24} />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-[var(--text-muted)] text-sm">
                        Say hello to start the conversation!
                    </div>
                ) : (
                    messages.map((msg, i) => {
                        const isMe = msg.senderId === session?.user?.id;
                        const showName =
                            conversation.type === "COURSE_GROUP" &&
                            !isMe &&
                            (i === 0 ||
                                messages[i - 1].senderId !== msg.senderId);
                        const showDateDivider =
                            i === 0 || dayLabel(messages[i - 1].createdAt) !== dayLabel(msg.createdAt);

                        return (
                            <React.Fragment key={msg.id}>
                                {showDateDivider && (
                                    <div className="flex items-center gap-3 my-2">
                                        <div className="flex-1 h-px bg-[var(--border)]" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                                            {dayLabel(msg.createdAt)}
                                        </span>
                                        <div className="flex-1 h-px bg-[var(--border)]" />
                                    </div>
                                )}
                            <div
                                className={`flex flex-col ${
                                    isMe ? "items-end" : "items-start"
                                }`}
                            >
                                {showName && (
                                    <span className="text-[10px] text-[var(--text-muted)] mb-1 ml-1">
                                        {msg.senderName} <span className="font-mono opacity-70">[{shortId(msg.senderId)}]</span>
                                    </span>
                                )}
                                {isMe && (
                                    <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mb-1 mr-1">
                                        System
                                    </span>
                                )}
                                {msg.attachment && (
                                    <a
                                        href={msg.attachment.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`flex items-center gap-2 max-w-[70%] rounded-2xl px-3 py-2 mb-1 border ${
                                            isMe
                                                ? "bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800"
                                                : "bg-[var(--surface-card)] border-[var(--border)]"
                                        }`}
                                    >
                                        <AttachmentIcon fileType={msg.attachment.fileType} />
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-xs font-semibold truncate max-w-[180px] text-[var(--text-primary)]">
                                                {msg.attachment.fileName}
                                            </span>
                                            <span className="text-[10px] text-[var(--text-muted)]">{formatFileSize(msg.attachment.fileSize)}</span>
                                        </div>
                                    </a>
                                )}
                                {msg.content && (
                                    <div
                                        className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                                            isMe
                                                ? "bg-indigo-600 text-white rounded-br-sm shadow-sm"
                                                : "bg-[var(--surface-card)] border border-[var(--border)] text-[var(--text-primary)] rounded-bl-sm"
                                        }`}
                                    >
                                        <p className="text-sm whitespace-pre-wrap">
                                            {msg.content}
                                        </p>
                                    </div>
                                )}
                                <span className="text-[10px] text-[var(--text-muted)] mt-1">
                                    {new Date(msg.createdAt).toLocaleTimeString(
                                        [],
                                        {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                        },
                                    )}
                                </span>
                            </div>
                            </React.Fragment>
                        );
                    })
                )}
                <div ref={endRef} />
            </div>

            {/* Input */}
            <div className="p-4 bg-[var(--surface-card)] border-t border-[var(--border)]/80">
                <form
                    onSubmit={handleSend}
                    className="relative flex items-end gap-2"
                >
                    <textarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                handleSend(e);
                            }
                        }}
                        placeholder="Type a message..."
                        className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all resize-none max-h-32 min-h-[44px]"
                        rows={1}
                    />
                    <button
                        type="submit"
                        disabled={!input.trim() || sending}
                        className="shrink-0 w-11 h-11 rounded-xl bg-sky-500 text-white flex items-center justify-center hover:bg-sky-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        {sending ? (
                            <IconLoader2 className="animate-spin" size={20} />
                        ) : (
                            <IconSend size={20} />
                        )}
                    </button>
                </form>
            </div>
        </div>
    );
}
