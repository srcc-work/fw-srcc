import React, { useState, useEffect } from "react";
import { Modal, TextInput, Loader, Avatar } from "@mantine/core";
import { IconSearch, IconUser } from "@tabler/icons-react";
import { useDebouncedValue } from "@mantine/hooks";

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
    const [debouncedQuery] = useDebouncedValue(query, 300);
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
        <Modal
            opened={opened}
            onClose={onClose}
            title={
                <span className="font-semibold text-[var(--text-primary)]">
                    New Message
                </span>
            }
            size="sm"
            radius="xl"
            classNames={{
                content: "border",
                header: "border-b border-[var(--border)]/80",
                close: "transition-colors",
            }}
        >
            <div className="flex flex-col gap-4">
                <TextInput
                    placeholder="Search by name or email..."
                    value={query}
                    onChange={(e) => setQuery(e.currentTarget.value)}
                    leftSection={
                        <IconSearch
                            size={16}
                            className="text-[var(--text-muted)]"
                        />
                    }
                    rightSection={loading ? <Loader size={16} /> : null}
                    radius="md"
                    classNames={{
                        input: "bg-[var(--surface)] border-[var(--border)] focus:border-sky-500",
                    }}
                />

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
                            <Avatar
                                src={user.avatarUrl}
                                radius="xl"
                                size="md"
                                color="blue"
                            >
                                <IconUser size={20} />
                            </Avatar>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                                    {user.fullName}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                    {user.email}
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
