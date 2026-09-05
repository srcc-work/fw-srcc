import React, { useState, useEffect } from "react";
import { Modal, TextInput, Loader, Avatar } from "@mantine/core";
import { IconSearch, IconUser } from "@tabler/icons-react";
import { useDebouncedValue } from "@mantine/hooks";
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
    const [debouncedQuery] = useDebouncedValue(query, 300);
    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [startingId, setStartingId] = useState<string | null>(null);

    // "Message Admin" is always the first result regardless of query (even
    // empty) — the backend's searchUsers returns it unconditionally for any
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
            radius="xl"
            classNames={{
                content: "dark:bg-slate-900 border dark:border-slate-800",
                header: "dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800/80",
                close: "dark:hover:bg-slate-800 transition-colors",
            }}
        >
            <div className="flex flex-col gap-4">
                <TextInput
                    placeholder="Search by name or email..."
                    value={query}
                    onChange={(e) => setQuery(e.currentTarget.value)}
                    leftSection={
                        <IconSearch size={16} className="text-slate-400" />
                    }
                    rightSection={loading ? <Loader size={16} /> : null}
                    radius="md"
                    classNames={{
                        input: "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 focus:border-sky-500",
                    }}
                />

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
                                    ? "bg-sky-50 dark:bg-sky-900/20 hover:bg-sky-100 dark:hover:bg-sky-900/30"
                                    : "hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            }`}
                        >
                            <Avatar
                                src={user.avatarUrl}
                                radius="xl"
                                size="md"
                                color={user.isSupport ? "sky" : "blue"}
                            >
                                <IconUser size={20} />
                            </Avatar>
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
                                    {user.isSupport ? "Get help from the Flextudy team" : user.email}
                                </p>
                            </div>
                            {startingId === user.id && (
                                <Loader size="sm" color="blue" />
                            )}
                        </button>
                    ))}
                </div>
            </div>
        </Modal>
    );
}
