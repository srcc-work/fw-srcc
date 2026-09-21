import React, { useState, useEffect } from "react";
import { Modal } from "@/components/ui/Modal";
import { Search1 as IconSearch, User2 as IconUser } from "@tailgrids/icons";
import { shortId } from "@/lib/shortId";

interface Props {
    opened: boolean;
    onClose: () => void;
    onSearch: (q: string) => Promise<any[]>;
    onStartConversation: (userId: string) => Promise<void>;
}

export function NewConversationModal({
    opened,
    onClose,
    onSearch,
    onStartConversation,
}: Props) {
    const [query, setQuery] = useState("");
    const [debouncedQuery, setDebouncedQuery] = useState("");
    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [startingId, setStartingId] = useState<string | null>(null);

    useEffect(() => {
        const t = setTimeout(() => setDebouncedQuery(query), 300);
        return () => clearTimeout(t);
    }, [query]);

    // "Message Admin" is always the first result regardless of query (even
    // empty) - the backend's searchUsers returns it unconditionally for any
    // non-admin caller, so a plain 0-2 char query still needs to hit the API
    // instead of short-circuiting to an empty list like this used to.
    useEffect(() => {
        if (!opened) return;
        setLoading(true);
        onSearch(debouncedQuery).then((res) => {
            setResults(res);
            setLoading(false);
        });
    }, [opened, debouncedQuery, onSearch]);

    const handleStart = async (userId: string) => {
        setStartingId(userId);
        await onStartConversation(userId);
        setStartingId(null);
        setQuery("");
        onClose();
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                    New Message
                </span>
            }
            size="sm"
        >
            <div className="flex flex-col gap-4">
                <div className="relative">
                    <IconSearch size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Search by name or email..."
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        className="w-full rounded-lg pl-9 pr-9 py-2 text-sm outline-none transition-colors bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 focus:border-[#11224E]"
                    />
                    {loading && (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border-2 border-slate-300 border-t-[#11224E] animate-spin" />
                    )}
                </div>

                <div className="flex flex-col gap-1 max-h-64 overflow-y-auto min-h-[100px]">
                    {query.length >= 2 && results.length === 0 && !loading && (
                        <p className="text-xs text-slate-500 text-center py-4">
                            No users found.
                        </p>
                    )}
                    {results.map((user) => (
                        <button
                            key={user.id}
                            onClick={() => handleStart(user.id)}
                            disabled={startingId !== null}
                            className={`flex items-center gap-3 p-3 rounded-xl transition-colors text-left ${
                                user.isSupport
                                    ? "bg-orange-50 dark:bg-orange-900/20 hover:bg-orange-100 dark:hover:bg-orange-900/30"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            }`}
                        >
                            {user.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={user.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
                            ) : (
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white ${user.isSupport ? "bg-[#F87B1B]" : "bg-[#11224E]"}`}>
                                    <IconUser size={20} />
                                </div>
                            )}
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-slate-200 truncate">
                                    {user.fullName}
                                    {!user.isSupport && (
                                        <span className="ml-2 text-[10px] font-mono font-normal text-slate-400">
                                            [{shortId(user.id)}]
                                        </span>
                                    )}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                    {user.isSupport ? "Get help from the support team" : user.email}
                                </p>
                            </div>
                            {startingId === user.id && (
                                <span className="w-4 h-4 rounded-full border-2 border-slate-300 border-t-[#11224E] animate-spin shrink-0" />
                            )}
                        </button>
                    ))}
                </div>
            </div>
        </Modal>
    );
}
