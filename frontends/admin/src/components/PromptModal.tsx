import React, { useState, useEffect } from "react";
import { Close } from "@tailgrids/icons";
const X = (p: any) => <Close {...p} />;
import { motion, AnimatePresence } from "motion/react";

interface PromptModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    initialValue?: string;
    confirmText?: string;
    onConfirm: (value: string) => void;
    onCancel: () => void;
}

export default function PromptModal({
    isOpen,
    title,
    message,
    initialValue = "",
    confirmText = "Save",
    onConfirm,
    onCancel,
}: PromptModalProps) {
    const [value, setValue] = useState(initialValue);

    useEffect(() => {
        if (isOpen) {
            setValue(initialValue);
        }
    }, [isOpen, initialValue]);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-[var(--surface)] backdrop-blur-sm"
                onClick={onCancel}
            ></div>
            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="relative w-full max-w-md bg-[var(--surface-card)] rounded-2xl shadow-xl border border-[var(--border)] p-6 overflow-hidden"
                    >
                        <div className="flex justify-between items-start mb-4">
                            <h3 className="text-lg font-semibold text-[var(--text-primary)]">
                                {title}
                            </h3>
                            <button
                                onClick={onCancel}
                                className="text-[var(--text-muted)] hover:text-[var(--text-muted)] dark:hover:text-[var(--text-muted)]"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <p className="text-sm text-[var(--text-muted)] mb-4">
                            {message}
                        </p>

                        <textarea
                            value={value}
                            onChange={(e) => setValue(e.target.value)}
                            placeholder="Enter details here..."
                            rows={4}
                            className="w-full px-3 py-2 bg-[var(--surface)] border border-[var(--border)] rounded-xl focus:ring-2 focus:ring-[#11224E]/30 focus:border-[#11224E] outline-none text-sm text-[var(--text-primary)] mb-6"
                            autoFocus
                        />

                        <div className="flex justify-end gap-3">
                            <button
                                onClick={() => onConfirm(value)}
                                className="px-4 py-2 text-sm font-medium text-white bg-[#F87B1B] hover:bg-[#e06e15] rounded-lg transition-colors shadow-sm"
                            >
                                {confirmText}
                            </button>
                            <button
                                onClick={onCancel}
                                className="px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface)] border border-[var(--border)] rounded-lg transition-colors"
                            >
                                Cancel
                            </button>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
