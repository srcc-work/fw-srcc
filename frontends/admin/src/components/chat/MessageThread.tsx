import React, { useRef, useEffect, useState, useLayoutEffect } from "react";
import { Message, Conversation } from "../../hooks/useChat";
import { supabase } from "@/lib/portal";
import { Send1, ChevronLeft, FileFormatPdf, FileText, Gallery } from "@tailgrids/icons";
import { shortId } from "@/lib/shortId";

function Spinner({ size = 20, light = false }: { size?: number; light?: boolean }) {
    return (
        <div
            className={`rounded-full border-2 animate-spin ${light ? "border-white/40 border-t-white" : "border-slate-200 border-t-[#11224E]"}`}
            style={{ width: size, height: size }}
        />
    );
}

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
    /** Closes the thread sheet. */
    onBack?: () => void;
}

export function MessageThread({
    conversation,
    messages,
    onSendMessage,
    onLoadMore,
    loading,
    onBack,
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

    if (!conversation) return null;

    return (
        <div className="relative flex h-full min-h-0 w-full flex-1 flex-col bg-white dark:bg-slate-950">
            {/* Header */}
            <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
                {onBack && (
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-[#11224E] hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                        <ChevronLeft size={16} />
                        Inbox
                    </button>
                )}
                <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-[#11224E] dark:text-white">{conversation.title}</h3>
                    <p className="text-xs text-slate-500">
                        {conversation.type === "COURSE_GROUP" ? "Group conversation" : "Direct conversation"}
                    </p>
                </div>
            </div>

            {/* Transcript */}
            <div ref={scrollRef} onScroll={handleScroll} className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                {loadingMore && (
                    <div className="flex justify-center py-2">
                        <Spinner size={20} />
                    </div>
                )}
                {loading ? (
                    <div className="flex h-full items-center justify-center">
                        <Spinner size={24} />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-500">
                        No messages yet. Say hello to start the conversation.
                    </div>
                ) : (
                    <ol className="flex flex-col">
                        {messages.map((msg, i) => {
                            const isMe = msg.senderId === session?.user?.id;
                            const prev = messages[i - 1];
                            const showDateDivider = i === 0 || dayLabel(prev.createdAt) !== dayLabel(msg.createdAt);
                            const sameSender = !showDateDivider && prev && prev.senderId === msg.senderId;

                            return (
                                <React.Fragment key={msg.id}>
                                    {showDateDivider && (
                                        <li className="my-3 flex items-center gap-3">
                                            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                                {dayLabel(msg.createdAt)}
                                            </span>
                                            <span className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                                        </li>
                                    )}
                                    <li className={`rounded-lg px-3 py-1.5 ${isMe ? "bg-slate-100 dark:bg-slate-800/60" : ""} ${sameSender ? "" : "mt-2"}`}>
                                        {!sameSender && (
                                            <p className="flex items-baseline gap-2 text-xs">
                                                <span className="font-semibold text-[#11224E] dark:text-slate-100">
                                                    {isMe ? "You" : msg.senderName}
                                                </span>
                                                {!isMe && conversation.type === "COURSE_GROUP" && (
                                                    <span className="font-mono text-[10px] text-slate-400">[{shortId(msg.senderId)}]</span>
                                                )}
                                                <span className="tabular-nums text-slate-400">
                                                    {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                                                </span>
                                            </p>
                                        )}
                                        {msg.attachment && (
                                            <a
                                                href={msg.attachment.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="my-1 flex max-w-sm items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                                            >
                                                <AttachmentIcon fileType={msg.attachment.fileType} />
                                                <span className="flex min-w-0 flex-col">
                                                    <span className="max-w-[220px] truncate text-xs font-semibold text-[#11224E] dark:text-slate-100">
                                                        {msg.attachment.fileName}
                                                    </span>
                                                    <span className="text-[10px] text-slate-500">{formatFileSize(msg.attachment.fileSize)}</span>
                                                </span>
                                            </a>
                                        )}
                                        {msg.content && (
                                            <p className="whitespace-pre-wrap break-words text-sm text-slate-800 dark:text-slate-200">{msg.content}</p>
                                        )}
                                    </li>
                                </React.Fragment>
                            );
                        })}
                    </ol>
                )}
                <div ref={endRef} />
            </div>

            {/* Composer */}
            <form onSubmit={handleSend} className="flex shrink-0 items-end gap-2 border-t border-slate-200 p-4 dark:border-slate-800">
                <textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleSend(e);
                        }
                    }}
                    placeholder="Write a message"
                    aria-label="Message"
                    className="max-h-32 min-h-[44px] flex-1 resize-none rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:border-[#11224E] dark:border-slate-800 dark:bg-slate-900/50"
                    rows={1}
                />
                <button
                    type="submit"
                    disabled={!input.trim() || sending}
                    className="inline-flex h-11 shrink-0 items-center gap-2 rounded-lg bg-[#11224E] px-4 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                    {sending ? <Spinner size={16} light /> : <Send1 size={16} />}
                    Send
                </button>
            </form>
        </div>
    );
}
