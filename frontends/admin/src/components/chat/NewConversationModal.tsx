import React, { useState, useEffect } from "react";
import { Search1 } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { TextInput } from "@/components/ui/FormFields";
import { Avatar } from "@/components/ui/Avatar";
import { useDebounce } from "@/hooks/useDebounce";

interface Props {
    opened: boolean;
    onClose: () => void;
    onSearch: (q: string) => Promise<any[]>;
    onStartConversation: (
        userId: string,
    ) => Promise<string | null> | Promise<void>;
}

export function NewConversationModal({
    opened,
    onClose,
    onSearch,
    onStartConversation,
}: Props) {
    const [query, setQuery] = useState("");
    const debouncedQuery = useDebounce(query, 300);
    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [startingId, setStartingId] = useState<string | null>(null);

    useEffect(() => {
        if (debouncedQuery.length >= 2) {
            setLoading(true);
            onSearch(debouncedQuery).then((res) => {
                setResults(res);
                setLoading(false);
            });
        } else {
            setResults([]);
        }
    }, [debouncedQuery, onSearch]);

    const handleStart = async (userId: string) => {
        setStartingId(userId);
        await onStartConversation(userId);
        setStartingId(null);
        setQuery("");
        onClose();
    };

    return (
        <Modal opened={opened} onClose={onClose} title="New message" size="sm" placement="drawer">
            <div className="flex flex-col gap-4">
                <TextInput
                    placeholder="Search by name or email..."
                    value={query}
                    onChange={setQuery}
                    leftSection={<Search1 size={16} className="text-[var(--text-muted)]" />}
                />
                {loading && (
                    <div className="w-4 h-4 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin -mt-3 self-end mr-2 dark:border-slate-700" />
                )}

                <div className="flex flex-col gap-1 max-h-64 overflow-y-auto min-h-[100px]">
                    {query.length > 0 && query.length < 2 && (
                        <p className="text-xs text-[var(--text-muted)] text-center py-4">
                            Type at least 2 characters to search
                        </p>
                    )}
                    {query.length >= 2 && results.length === 0 && !loading && (
                        <p className="text-xs text-[var(--text-muted)] text-center py-4">
                            No users found.
                        </p>
                    )}
                    {results.map((user) => (
                        <button
                            key={user.id}
                            onClick={() => handleStart(user.id)}
                            disabled={startingId !== null}
                            className="flex items-center gap-3 p-3 rounded-xl hover:bg-[var(--surface)] transition-colors text-left"
                        >
                            <Avatar name={user.fullName} avatarUrl={user.avatarUrl} />
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                                    {user.fullName}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                    {user.email}
                                </p>
                            </div>
                            {startingId === user.id && (
                                <div className="w-4 h-4 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin shrink-0 dark:border-slate-700" />
                            )}
                        </button>
                    ))}
                </div>
            </div>
        </Modal>
    );
}
