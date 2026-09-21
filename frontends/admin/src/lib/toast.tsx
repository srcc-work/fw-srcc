"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Check, Close, InfoTriangle, InfoCircle } from "@tailgrids/icons";

type ToastColor = "teal" | "red" | "gray" | "blue" | string;

interface ToastItem {
    id: number;
    title?: string;
    message: string;
    color: ToastColor;
}

interface ShowToastArgs {
    title?: string;
    message: string;
    color?: ToastColor;
}

const ToastContext = createContext<((args: ShowToastArgs) => void) | null>(null);

let toastId = 0;

// Solid saturated icon tile + white icon, never a light tint behind a
// matching-hue icon (locked "no duotone" rule - applies to every icon tile,
// this one included, not just dashboard StatCards).
function toastVisual(color: ToastColor) {
    if (color === "teal") return { icon: <Check size={18} />, bg: "#0CA678" };
    if (color === "red") return { icon: <Close size={18} />, bg: "#E03131" };
    if (color === "gray") return { icon: <InfoTriangle size={18} />, bg: "#5C6B85" };
    return { icon: <InfoCircle size={18} />, bg: "#11224E" };
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);

    const show = useCallback((args: ShowToastArgs) => {
        const id = ++toastId;
        setItems((prev) => [...prev, { id, color: "blue", ...args }]);
        setTimeout(() => {
            setItems((prev) => prev.filter((t) => t.id !== id));
        }, 4000);
    }, []);

    return (
        <ToastContext.Provider value={show}>
            {children}
            <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)]">
                {items.map((t) => {
                    const v = toastVisual(t.color);
                    return (
                        <div
                            key={t.id}
                            className="flex items-start gap-3 rounded-xl border border-black/5 bg-white shadow-lg p-3.5 animate-in fade-in slide-in-from-top-2"
                        >
                            <div
                                className="shrink-0 flex items-center justify-center rounded-lg w-8 h-8 text-white"
                                style={{ backgroundColor: v.bg }}
                            >
                                {v.icon}
                            </div>
                            <div className="min-w-0 flex-1">
                                {t.title && <div className="text-sm font-semibold text-[#11224E]">{t.title}</div>}
                                <div className="text-sm text-[#5C6B85]">{t.message}</div>
                            </div>
                            <button
                                onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
                                className="shrink-0 text-[#94A3B8] hover:text-[#5C6B85]"
                                aria-label="Dismiss"
                            >
                                <Close size={14} />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}

function useToast() {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error("useToast must be used within ToastProvider");
    return ctx;
}

/**
 * Drop-in replacement for `@mantine/notifications`' `notifications.show(...)`
 * - same `{title, message, color}` call shape, so migrated pages only need
 * to change the import, not the call sites. Must be called from inside a
 * component (uses a hook internally via `useToastNotifications`).
 */
export function useNotifications() {
    const show = useToast();
    return { show };
}
