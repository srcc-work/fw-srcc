import React, { useRef, useEffect, useState, useLayoutEffect } from "react";
import { Message, Conversation } from "../../hooks/useChat";
import { supabase, getApiBaseUrl } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import { IconSend, IconLoader2, IconShieldCheck, IconChevronLeft, IconPaperclip, IconFileTypePdf, IconFileTypeDoc, IconPhoto, IconX } from "@tabler/icons-react";

const ATTACHMENT_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.gif";
const ATTACHMENT_MAX_BYTES = 20 * 1024 * 1024;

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

const ROLE_LABELS: Record<string, string> = {
    ADMIN: "Admin Team",
    TEACHER: "Teacher",
    PARENT: "Parent",
    STUDENT: "Student",
};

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
    onSendMessage: (text: string, attachment?: { path: string; fileName: string; fileType: string; fileSize: number }) => Promise<void>;
    onLoadMore?: () => Promise<number>;
    loading?: boolean;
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
    const [pendingFile, setPendingFile] = useState<File | null>(null);
    const [attachError, setAttachError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const endRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);

    // When conversation changes, reset hasMore
    useEffect(() => {
        setHasMore(true);
        setPendingFile(null);
        setAttachError(null);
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

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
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
        if ((!input.trim() && !pendingFile) || sending || !conversation) return;

        setSending(true);
        let attachment: { path: string; fileName: string; fileType: string; fileSize: number } | undefined;
        if (pendingFile) {
            try {
                const token = session?.access_token;
                const urlRes = await fetch(
                    `${getApiBaseUrl()}/inbox/conversations/${conversation.id}/attachments/upload-url`,
                    {
                        method: "POST",
                        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                        body: JSON.stringify({ fileName: pendingFile.name, fileType: pendingFile.type }),
                    },
                );
                const urlData = await urlRes.json();
                if (!urlData.success) throw new Error(urlData.error || "Failed to get upload URL");
                const uploadRes = await fetch(urlData.uploadUrl, { method: "PUT", body: pendingFile });
                if (!uploadRes.ok) throw new Error("Failed to upload file");
                attachment = { path: urlData.path, fileName: pendingFile.name, fileType: pendingFile.type, fileSize: pendingFile.size };
            } catch (err: any) {
                setAttachError(err.message || "Failed to upload attachment");
                setSending(false);
                return;
            }
        }

        await onSendMessage(input.trim(), attachment);
        setInput("");
        setPendingFile(null);
        setSending(false);
    };

    if (!conversation) {
        return (
            <div className="flex-1 flex-col items-center justify-center p-8 bg-slate-50/20 dark:bg-slate-900/5 hidden md:flex">
                <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-4">
                    <IconSend size={32} />
                </div>
                <h2 className="text-xl font-medium text-slate-600 dark:text-slate-400">
                    Select a conversation to start messaging
                </h2>
            </div>
        );
    }

    return (
        <div className={`flex-1 flex-col bg-slate-50/20 dark:bg-slate-900/5 h-full relative min-h-0 ${conversation ? 'flex' : 'hidden md:flex'}`}>
            {/* Header */}
            <div className="h-16 border-b border-slate-100 dark:border-slate-800/80 px-4 md:px-6 flex items-center bg-white/50 dark:bg-slate-900/20 backdrop-blur-sm sticky top-0 z-10 gap-3">
                <button className="md:hidden text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 transition-colors" onClick={onBack}>
                    <IconChevronLeft size={24} />
                </button>
                <div>
                    <h2 className="font-semibold text-slate-900 dark:text-white text-lg flex items-center gap-2">
                        {conversation.title}
                        {conversation.type === "DIRECT" && !conversation.isAdminCounterpart && conversation.participants?.[0]?.userId && (
                            <span className="text-[10px] font-normal text-slate-400 font-mono">
                                [{shortId(conversation.participants[0].userId)}]
                            </span>
                        )}
                        {conversation.counterpartRole && (
                            <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                                    conversation.counterpartRole === "ADMIN"
                                        ? "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300"
                                        : conversation.counterpartRole === "TEACHER"
                                          ? "bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300"
                                          : conversation.counterpartRole === "PARENT"
                                            ? "bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300"
                                            : "bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300"
                                }`}
                            >
                                {conversation.counterpartRole === "ADMIN" && <IconShieldCheck size={11} />}
                                {ROLE_LABELS[conversation.counterpartRole]}
                            </span>
                        )}
                    </h2>
                    <p className="text-xs text-slate-500">
                        {conversation.type === "COURSE_GROUP"
                            ? "Course Group"
                            : "Direct Message"}
                    </p>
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
                            className="animate-spin text-slate-400"
                            size={20}
                        />
                    </div>
                )}
                {loading ? (
                    <div className="flex items-center justify-center h-full text-sky-500">
                        <IconLoader2 className="animate-spin" size={24} />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex items-center justify-center h-full text-slate-400 text-sm">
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
                                        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                            {dayLabel(msg.createdAt)}
                                        </span>
                                        <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
                                    </div>
                                )}
                            <div
                                className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                            >
                                {showName && (
                                    <span className="text-[10px] text-slate-500 mb-1 ml-1">
                                        {msg.senderName} <span className="text-slate-400 font-mono">[{shortId(msg.senderId)}]</span>
                                    </span>
                                )}
                                {msg.attachment && (
                                    <a
                                        href={msg.attachment.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className={`flex items-center gap-2 max-w-[70%] rounded-2xl px-3 py-2 mb-1 border ${
                                            isMe
                                                ? "bg-sky-50 dark:bg-sky-900/20 border-sky-200 dark:border-sky-800"
                                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                                        }`}
                                    >
                                        <AttachmentIcon fileType={msg.attachment.fileType} />
                                        <div className="flex flex-col min-w-0">
                                            <span className="text-xs font-semibold truncate max-w-[180px] text-slate-800 dark:text-slate-100">
                                                {msg.attachment.fileName}
                                            </span>
                                            <span className="text-[10px] text-slate-400">{formatFileSize(msg.attachment.fileSize)}</span>
                                        </div>
                                    </a>
                                )}
                                {msg.content && (
                                    <div
                                        className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                                            isMe
                                                ? "bg-sky-500 text-white rounded-br-sm"
                                                : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-bl-sm"
                                        }`}
                                    >
                                        <p className="text-sm whitespace-pre-wrap">
                                            {msg.content}
                                        </p>
                                    </div>
                                )}
                                <span className="text-[10px] text-slate-400 mt-1">
                                    {new Date(msg.createdAt).toLocaleTimeString(
                                        [],
                                        { hour: "2-digit", minute: "2-digit" },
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
            <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800/80">
                {(pendingFile || attachError) && (
                    <div className="flex items-center gap-2 mb-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 text-xs">
                        {attachError ? (
                            <span className="text-rose-500 flex-1">{attachError}</span>
                        ) : pendingFile ? (
                            <>
                                <AttachmentIcon fileType={pendingFile.type} size={16} />
                                <span className="flex-1 truncate font-semibold text-slate-700 dark:text-slate-200">
                                    {pendingFile.name}
                                </span>
                                <span className="text-slate-400">{formatFileSize(pendingFile.size)}</span>
                                <button type="button" onClick={() => setPendingFile(null)} className="text-slate-400 hover:text-slate-600">
                                    <IconX size={14} />
                                </button>
                            </>
                        ) : null}
                    </div>
                )}
                <form
                    onSubmit={handleSend}
                    className="relative flex items-end gap-2"
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept={ATTACHMENT_ACCEPT}
                        onChange={handleFileSelect}
                        className="hidden"
                    />
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach a file"
                        className="shrink-0 w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                        <IconPaperclip size={18} />
                    </button>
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
                        className="flex-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-sm outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500 transition-all resize-none max-h-32 min-h-[44px]"
                        rows={1}
                    />
                    <button
                        type="submit"
                        disabled={(!input.trim() && !pendingFile) || sending}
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
