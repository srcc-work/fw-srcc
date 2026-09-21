import React from "react";
import { Conversation } from "../../hooks/useChat";
import { shortId } from "@/lib/shortId";
import { Search1, Comment1, UserMultiple1, User2, Shield1Check } from "@tailgrids/icons";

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
            return parsed.text ? `📎 ${parsed.fileName} · ${parsed.text}` : `📎 ${parsed.fileName}`;
        }
    } catch {}
    return content;
}

interface Props {
    conversations: Conversation[];
    activeId: string | null;
    onSelect: (id: string) => void;
    onNew: () => void;
}

export function ConversationList({
    conversations,
    activeId,
    onSelect,
    onNew,
}: Props) {
    return (
        <div className="w-80 border-r border-[var(--border)]/80 flex flex-col bg-[var(--surface)]/50">
            <div className="p-4 border-b border-[var(--border)]/80 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-[var(--text-primary)]">
                        Chats
                    </h2>
                    <button
                        onClick={onNew}
                        className="text-[#11224E] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 p-1.5 rounded-md transition-colors"
                    >
                        <Comment1 size={20} />
                    </button>
                </div>
                <div className="relative">
                    <Search1
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                        size={16}
                    />
                    <input
                        type="text"
                        placeholder="Search conversations..."
                        className="w-full pl-9 pr-3 h-10 text-xs rounded-xl border border-[var(--border)] bg-[var(--surface-card)] outline-none focus:border-[#11224E]"
                    />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2">
                {conversations.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-[var(--text-muted)]">
                        <Comment1
                            size={36}
                            className="mb-2"
                        />
                        <span className="text-xs font-medium">
                            No active chats
                        </span>
                    </div>
                ) : (
                    conversations.map((conv) => (
                        <button
                            key={conv.id}
                            onClick={() => onSelect(conv.id)}
                            className={`w-full text-left p-3 rounded-xl mb-1 flex items-start gap-3 transition-colors ${
                                activeId === conv.id
                                    ? "bg-[var(--surface-card)] border border-[#11224E] dark:border-slate-500"
                                    : "hover:bg-[var(--surface)] border border-transparent"
                            }`}
                        >
                            <div className="relative shrink-0">
                                <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center overflow-hidden">
                                    {conv.avatarUrl ? (
                                        <img
                                            src={conv.avatarUrl}
                                            alt={conv.title}
                                            className="w-full h-full object-cover"
                                        />
                                    ) : conv.type === "COURSE_GROUP" ? (
                                        <UserMultiple1
                                            size={20}
                                            className="text-[var(--text-muted)]"
                                        />
                                    ) : (
                                        <User2
                                            size={20}
                                            className="text-[var(--text-muted)]"
                                        />
                                    )}
                                </div>
                                {conv.unreadCount > 0 && (
                                    <div className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-[#E11D48] border-2 border-white dark:border-[var(--surface)] rounded-full flex items-center justify-center">
                                        <span className="text-[9px] font-bold text-white leading-none">{conv.unreadCount}</span>
                                    </div>
                                )}
                            </div>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between mb-0.5">
                                    <h3
                                        className={`text-sm truncate pr-2 flex items-center gap-1 min-w-0 ${activeId === conv.id ? "font-semibold text-[var(--text-primary)]" : "font-medium text-[var(--text-primary)] "}`}
                                    >
                                        <span className="truncate">
                                            {conv.title}
                                        </span>
                                        {conv.type === "DIRECT" && !conv.isAdminCounterpart && conv.participants?.[0]?.userId && (
                                            <span className="text-[9px] font-mono text-[var(--text-muted)] shrink-0">
                                                [{shortId(conv.participants[0].userId)}]
                                            </span>
                                        )}
                                        {conv.counterpartRole && (
                                            <span
                                                className={`inline-flex items-center gap-0.5 w-fit shrink-0 text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full ${
                                                    conv.counterpartRole === "ADMIN"
                                                        ? "bg-[#11224E] text-white"
                                                        : conv.counterpartRole === "TEACHER"
                                                          ? "bg-emerald-600 text-white"
                                                          : "bg-slate-500 text-white"
                                                }`}
                                            >
                                                {conv.counterpartRole === "ADMIN" && <Shield1Check size={10} />}
                                                {ROLE_LABELS[conv.counterpartRole]}
                                            </span>
                                        )}
                                    </h3>
                                    {conv.lastMessage && (
                                        <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                                            {new Date(
                                                conv.lastMessage.createdAt,
                                            ).toLocaleTimeString([], {
                                                hour: "2-digit",
                                                minute: "2-digit",
                                            })}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                    {conv.lastMessage ? (
                                        <>
                                            {conv.type === "COURSE_GROUP" && (
                                                <span className="font-medium mr-1">
                                                    {
                                                        conv.lastMessage.senderName.split(
                                                            " ",
                                                        )[0]
                                                    }
                                                    :
                                                </span>
                                            )}
                                            {previewText(conv.lastMessage.content)}
                                        </>
                                    ) : (
                                        <span className="italic opacity-60">
                                            No messages yet
                                        </span>
                                    )}
                                </p>
                            </div>
                        </button>
                    ))
                )}
            </div>
        </div>
    );
}
