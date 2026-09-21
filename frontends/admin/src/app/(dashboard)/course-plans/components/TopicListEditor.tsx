"use client";
import { useState } from "react";
import useSWR from "swr";
import { Plus, Trash1, ArrowUpward, ArrowDownward, DoubleCheckMark } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/FormFields";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useNotifications } from "@/lib/toast";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export interface Topic {
    id: string;
    title: string;
    sortOrder: number;
}

// TextInput (shared FormFields wrapper) has no onBlur passthrough, and a
// controlled value tied straight to the SWR-fetched title would fight the
// user's keystrokes - keeps its own draft buffer, commits on blur only.
function RenamableTitle({ topic, onCommit, textColor, borderColor, surface }: { topic: Topic; onCommit: (title: string) => void; textColor: string; borderColor: string; surface: string }) {
    const [draft, setDraft] = useState(topic.title);
    return (
        <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
                if (draft.trim() && draft !== topic.title) onCommit(draft.trim());
                else setDraft(topic.title);
            }}
            className="flex-1 rounded-lg px-3 py-2 text-sm outline-none transition-colors focus:ring-2 focus:ring-offset-0"
            style={{ backgroundColor: surface, border: `1px solid ${borderColor}`, color: textColor }}
        />
    );
}

// Admin's syllabus editor for one batch (subject-slot) - the source list
// teach's Course Plans page marks topics covered against, and class's My
// Courses reads read-only. See CLAUDE.md admin IA "Batches & Course Plans".
export function TopicListEditor({ batchId, batchLabel, token }: { batchId: string; batchLabel: string; token: string }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const [newTitle, setNewTitle] = useState("");
    const [saving, setSaving] = useState(false);
    const [pendingDelete, setPendingDelete] = useState<Topic | null>(null);

    const { data, isLoading, mutate } = useSWR(
        token && batchId ? [`/admin/batches/${batchId}/topics`, token] : null,
        swrFetcher,
    );
    const topics: Topic[] = data?.topics || [];

    async function addTopic() {
        const title = newTitle.trim();
        if (!title) return;
        setSaving(true);
        try {
            await apiFetch(`/admin/batches/${batchId}/topics`, token, {
                method: "POST",
                body: JSON.stringify({ title }),
            });
            setNewTitle("");
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Couldn't add topic", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    }

    async function renameTopic(topic: Topic, title: string) {
        if (!title.trim() || title === topic.title) return;
        try {
            await apiFetch(`/admin/topics/${topic.id}`, token, {
                method: "PATCH",
                body: JSON.stringify({ title: title.trim() }),
            });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Couldn't rename topic", message: err.message, color: "red" });
        }
    }

    async function move(topic: Topic, direction: -1 | 1) {
        const sorted = [...topics].sort((a, b) => a.sortOrder - b.sortOrder);
        const idx = sorted.findIndex((t) => t.id === topic.id);
        const swapIdx = idx + direction;
        if (swapIdx < 0 || swapIdx >= sorted.length) return;
        const other = sorted[swapIdx];
        try {
            await Promise.all([
                apiFetch(`/admin/topics/${topic.id}`, token, { method: "PATCH", body: JSON.stringify({ sortOrder: other.sortOrder }) }),
                apiFetch(`/admin/topics/${other.id}`, token, { method: "PATCH", body: JSON.stringify({ sortOrder: topic.sortOrder }) }),
            ]);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Couldn't reorder", message: err.message, color: "red" });
        }
    }

    async function confirmDelete() {
        if (!pendingDelete) return;
        try {
            await apiFetch(`/admin/topics/${pendingDelete.id}`, token, { method: "DELETE" });
            notifications.show({ title: "Topic removed", message: `"${pendingDelete.title}" was deleted.`, color: "teal" });
            setPendingDelete(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Couldn't delete topic", message: err.message, color: "red" });
        }
    }

    const sorted = [...topics].sort((a, b) => a.sortOrder - b.sortOrder);

    return (
        <div className="rounded-xl border p-5" style={{ borderColor: c.border, backgroundColor: c.surface }}>
            <div className="flex items-center gap-2 mb-4">
                <DoubleCheckMark size={18} style={{ color: colors.primary }} />
                <p className="font-semibold text-sm" style={{ color: c.textPrimary }}>{batchLabel} - Syllabus</p>
            </div>

            <div className="flex items-center gap-2 mb-4">
                <TextInput
                    placeholder="Add a topic/chapter..."
                    value={newTitle}
                    onChange={setNewTitle}
                    className="flex-1"
                />
                <Button size="sm" leftSection={<Plus size={14} />} loading={saving} onClick={addTopic} disabled={!newTitle.trim()}>
                    Add
                </Button>
            </div>

            {isLoading ? (
                <p className="text-sm" style={{ color: c.textMuted }}>Loading topics...</p>
            ) : sorted.length === 0 ? (
                <p className="text-sm" style={{ color: c.textMuted }}>No topics yet - add the first one above.</p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {sorted.map((t, i) => (
                        <li
                            key={t.id}
                            className="flex items-center gap-2 rounded-lg border px-3 py-2"
                            style={{ borderColor: c.border }}
                        >
                            <span className="text-xs font-semibold w-5 shrink-0" style={{ color: c.textMuted }}>{i + 1}.</span>
                            <RenamableTitle topic={t} onCommit={(title) => renameTopic(t, title)} textColor={c.textPrimary} borderColor={c.border} surface={c.surface} />
                            <button
                                onClick={() => move(t, -1)}
                                disabled={i === 0}
                                className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Move up"
                            >
                                <ArrowUpward size={14} />
                            </button>
                            <button
                                onClick={() => move(t, 1)}
                                disabled={i === sorted.length - 1}
                                className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed"
                                title="Move down"
                            >
                                <ArrowDownward size={14} />
                            </button>
                            <button
                                onClick={() => setPendingDelete(t)}
                                className="p-1.5 rounded hover:bg-rose-50 text-rose-600"
                                title="Delete topic"
                            >
                                <Trash1 size={14} />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            <ConfirmModal
                opened={!!pendingDelete}
                onClose={() => setPendingDelete(null)}
                onConfirm={confirmDelete}
                title="Delete topic?"
                message={`"${pendingDelete?.title}" will be removed from this batch's syllabus, including any completion marks recorded against it.`}
                confirmLabel="Delete"
                danger
            />
        </div>
    );
}
