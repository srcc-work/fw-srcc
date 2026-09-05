"use client";

import { IconLoader2 } from "@tabler/icons-react";
const Loader2 = (p: any) => <IconLoader2 {...p} />;
import React from "react";

interface CreateClassModalProps {
    show: boolean;
    creating: boolean;
    newClassData: { title: string; duration: string; description: string };
    setNewClassData: (data: any) => void;
    handleCreateSubmit: (e: React.FormEvent) => void;
    setShowCreateModal: (v: boolean) => void;
}

export default function CreateClassModal({
    show,
    creating,
    newClassData,
    setNewClassData,
    handleCreateSubmit,
    setShowCreateModal,
}: CreateClassModalProps) {
    if (!show) return null;

    return (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 backdrop-blur-md">
            <div className="bg-white dark:bg-slate-900 rounded-[var(--card-radius)] p-10 max-w-lg w-full shadow-2xl border border-slate-100 dark:border-slate-800">
                <h2 className="text-3xl font-black mb-8 text-slate-900 dark:text-slate-100">
                    Schedule New Session
                </h2>
                <form
                    onSubmit={handleCreateSubmit}
                    className="flex flex-col gap-6"
                >
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                            Lesson Name
                        </label>
                        <input
                            type="text"
                            required
                            value={newClassData.title}
                            onChange={(e) =>
                                setNewClassData({
                                    ...newClassData,
                                    title: e.target.value,
                                })
                            }
                            className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/20 font-medium transition-all"
                            placeholder="e.g. Advanced Calculus Ch 4"
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                                Date & Time
                            </label>
                            <input
                                type="datetime-local"
                                required
                                value={(newClassData as any).scheduledFor || ""}
                                onChange={(e) =>
                                    setNewClassData({
                                        ...newClassData,
                                        scheduledFor: e.target.value,
                                    })
                                }
                                className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/20 font-medium transition-all"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                                Duration (min)
                            </label>
                            <input
                                type="number"
                                value={newClassData.duration}
                                onChange={(e) =>
                                    setNewClassData({
                                        ...newClassData,
                                        duration: e.target.value,
                                    })
                                }
                                className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/20 font-medium transition-all"
                            />
                        </div>
                    </div>
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1">
                            Description / Notes
                        </label>
                        <textarea
                            value={newClassData.description}
                            onChange={(e) =>
                                setNewClassData({
                                    ...newClassData,
                                    description: e.target.value,
                                })
                            }
                            className="w-full p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/20 font-medium transition-all h-28 resize-none"
                            placeholder="Topics to cover, prerequisites, etc."
                        />
                    </div>
                    <div className="flex gap-4 mt-4">
                        <button
                            type="button"
                            onClick={() => setShowCreateModal(false)}
                            className="flex-1 py-4 font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-2xl transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={creating}
                            className="flex-1 py-4 font-bold bg-sky-600 hover:bg-sky-700 text-white rounded-2xl transition-all shadow-lg shadow-sky-200 dark:shadow-none flex justify-center items-center"
                        >
                            {creating ? (
                                <Loader2 className="animate-spin" size={20} />
                            ) : (
                                "Create Class"
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
