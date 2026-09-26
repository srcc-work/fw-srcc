"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { Check, Close, InfoTriangle, InfoCircle } from "@tailgrids/icons";

type ToastColor = "teal" | "red" | "gray" | "blue" | string;

interface ToastItem {
    id: number | string;
    title?: string;
    message: string;
    color: ToastColor;
    loading?: boolean;
}

interface ShowToastArgs {
    id?: number | string;
    title?: string;
    message: string;
    color?: ToastColor;
    loading?: boolean;
    /** false = stays until explicitly dismissed/updated; number = ms until auto-dismiss (default 4000). */
    autoClose?: boolean | number;
}

interface ToastCtxValue {
    show: (args: ShowToastArgs) => void;
    update: (args: ShowToastArgs) => void;
}

const ToastContext = createContext<ToastCtxValue | null>(null);

let toastId = 0;

/** Icon + accent color per toast color, matching the old Mantine notification look. */
function toastVisual(color: ToastColor, loading?: boolean) {
    if (loading) return { icon: <span className="w-[18px] h-[18px] rounded-full border-2 border-white/40 border-t-white animate-spin inline-block" />, accent: "#FFFFFF", bg: "#11224E" };
    if (color === "teal") return { icon: <Check size={18} />, accent: "#FFFFFF", bg: "#059669" };
    if (color === "red") return { icon: <Close size={18} />, accent: "#FFFFFF", bg: "#DC2626" };
    if (color === "gray") return { icon: <InfoTriangle size={18} />, accent: "#FFFFFF", bg: "#5C6B85" };
    if (color === "orange") return { icon: <InfoTriangle size={18} />, accent: "#FFFFFF", bg: "#E8590C" };
    return { icon: <InfoCircle size={18} />, accent: "#FFFFFF", bg: "#11224E" };
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);

    const upsert = useCallback((args: ShowToastArgs) => {
        const id = args.id ?? ++toastId;
        setItems((prev) => {
            const next: ToastItem = { color: "blue", ...args, id };
            const existingIdx = prev.findIndex((t) => t.id === id);
            if (existingIdx === -1) return [...prev, next];
            const copy = prev.slice();
            copy[existingIdx] = next;
            return copy;
        });
        if (args.autoClose !== false) {
            const delay = typeof args.autoClose === "number" ? args.autoClose : 4000;
            setTimeout(() => {
                setItems((prev) => prev.filter((t) => t.id !== id));
            }, delay);
        }
    }, []);

    return (
        <ToastContext.Provider value={{ show: upsert, update: upsert }}>
            {children}
            <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-[340px] max-w-[calc(100vw-2rem)]">
                {items.map((t) => {
                    const v = toastVisual(t.color, t.loading);
                    return (
                        <div
                            key={t.id}
                            className="flex items-start gap-3 rounded-xl border border-black/5 bg-white shadow-lg p-3.5 animate-in fade-in slide-in-from-top-2"
                        >
                            <div
                                className="shrink-0 flex items-center justify-center rounded-lg w-8 h-8"
                                style={{ backgroundColor: v.bg, color: v.accent }}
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
    return useToast();
}
