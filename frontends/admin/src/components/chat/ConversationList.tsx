import React, { useMemo, useState } from "react";
import { Conversation } from "../../hooks/useChat";
import { shortId } from "@/lib/shortId";
import { Search1, Comment1, ChevronRight } from "@tailgrids/icons";

const ROLE_LABELS: Record<string, string> = {
    ADMIN: "Admin Team",
    TEACHER: "Teacher",
    STUDENT: "Student",
};

// The list endpoint returns `lastMessage.content` straight from the DB -
// for an attachment message that's the raw `{__attachment:true,...}` JSON
// marker (see chat-controllers.ts's getConversations), not the parsed
// text MessageThread shows. Render it as a filename preview here too
// instead of leaking the JSON.
function previewText(content: string): string {
    try {
        const parsed = JSON.parse(content);
        if (parsed && parsed.__attachment && typeof parsed.fileName === "string") {
            return parsed.text ? `Attachment: ${parsed.fileName} · ${parsed.text}` : `Attachment: ${parsed.fileName}`;
        }
    } catch {}
    return content;
}

function stamp(iso: string): string {
    const d = new Date(iso);
    if (d.toDateString() === new Date().toDateString()) {
        return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

interface Props {
    conversations: Conversation[];
    activeId: string | null;
    onSelect: (id: string) => void;
    onNew: () => void;
}

/** Inbox index: one ruled list grouped by unread state; threads open in a sheet. */
export function ConversationList({ conversations, activeId, onSelect, onNew }: Props) {
    const [query, setQuery] = useState("");
    const visible = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return conversations;
        return conversations.filter((c) => c.title.toLowerCase().includes(q));
    }, [conversations, query]);
    const unreadTotal = conversations.reduce((n, c) => n + (c.unreadCount || 0), 0);

    return (
        <section className="mx-auto w-full max-w-4xl px-4 py-6 md:px-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-[#11224E] dark:text-white">Inbox</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {conversations.length} conversation{conversations.length === 1 ? "" : "s"}
                        {unreadTotal > 0 ? ` · ${unreadTotal} unread` : ""}
                    </p>
                </div>
                <div className="flex w-full items-center gap-2 sm:w-auto">
                    <div className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
                        <Search1 className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search conversations"
                            aria-label="Search conversations"
                            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-[#11224E] dark:border-slate-800 dark:bg-slate-900/50"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={onNew}
                        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-[#F87B1B] px-4 text-sm font-semibold text-white hover:bg-[#E06A0F]"
                    >
                        <Comment1 size={16} />
                        New chat
                    </button>
                </div>
            </div>

            {visible.length === 0 ? (
                <div className="mt-6 border-y border-slate-200 py-12 text-center dark:border-slate-800">
                    <p className="text-sm font-medium text-slate-500">
                        {conversations.length === 0 ? "No conversations yet." : "No conversations match your search."}
                    </p>
                </div>
            ) : (
                <ul className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/40">
                    {visible.map((conv) => {
                        const unread = conv.unreadCount > 0;
                        return (
                            <li key={conv.id}>
                                <button
                                    onClick={() => onSelect(conv.id)}
                                    aria-current={activeId === conv.id ? "true" : undefined}
                                    className="grid w-full grid-cols-[1fr_auto] items-center gap-4 px-5 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                                >
                                    <div className="min-w-0">
                                        <p className="flex items-baseline gap-2">
                                            <span className={`truncate text-sm ${unread ? "font-bold text-[#11224E] dark:text-white" : "font-semibold text-slate-800 dark:text-slate-200"}`}>
                                                {conv.title}
                                            </span>
                                            {conv.counterpartRole && (
                                                <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                                    {ROLE_LABELS[conv.counterpartRole]}
                                                </span>
                                            )}
                                            {conv.type === "DIRECT" && !conv.isAdminCounterpart && conv.participants?.[0]?.userId && (
                                                <span className="shrink-0 font-mono text-[10px] font-normal text-slate-400">
                                                    [{shortId(conv.participants[0].userId)}]
                                                </span>
                                            )}
                                        </p>
                                        <p className={`mt-0.5 truncate text-sm ${unread ? "text-slate-700 dark:text-slate-300" : "text-slate-500 dark:text-slate-400"}`}>
                                            {conv.lastMessage ? (
                                                <>
                                                    {conv.type === "COURSE_GROUP" && (
                                                        <span className="mr-1 font-medium">{conv.lastMessage.senderName.split(" ")[0]}:</span>
                                                    )}
                                                    {previewText(conv.lastMessage.content)}
                                                </>
                                            ) : (
                                                <span className="italic opacity-70">No messages yet</span>
                                            )}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="text-right">
                                            {conv.lastMessage && <p className="text-xs tabular-nums text-slate-400">{stamp(conv.lastMessage.createdAt)}</p>}
                                            {unread && <p className="mt-0.5 text-xs font-bold tabular-nums text-[#F87B1B]">{conv.unreadCount} new</p>}
                                        </div>
                                        <ChevronRight size={16} className="text-slate-300" />
                                    </div>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
