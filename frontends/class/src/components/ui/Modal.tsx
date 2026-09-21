"use client";

import { Dialog as TgDialog } from "@/components/tailgrids/core/dialog";
import { Heading } from "react-aria-components";

export interface ModalProps {
    opened: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    size?: "sm" | "md" | "lg" | "xl" | string;
    children: React.ReactNode;
    /** Body gets no padding, for modals that manage their own scroll area/footer. */
    noPadding?: boolean;
}

// Explicit w-[...] (not w-full) - Dialog sits as a flex item inside the
// ModalOverlay's flex row, so w-full resolves against the item's own
// content-based preferred size (a flex item, not a block), not the viewport -
// it silently never filled out to max-w. Explicit width fixes that.
const SIZE_MAP: Record<string, string> = {
    sm: "w-[480px] max-w-[calc(100%-2rem)]",
    md: "w-[640px] max-w-[calc(100%-2rem)]",
    lg: "w-[860px] max-w-[calc(100%-2rem)]",
    xl: "w-[1100px] max-w-[calc(100%-2rem)]",
};

/** Real TailGrid Dialog (react-aria-components Modal+Dialog) - keeps the old
 * opened/onClose/title/size/noPadding API so call sites don't change. */
export function Modal({ opened, onClose, title, size = "md", children, noPadding = false }: ModalProps) {
    const width = SIZE_MAP[size] ?? "";

    return (
        <TgDialog
            isOpen={opened}
            onOpenChange={(next) => { if (!next) onClose(); }}
            showCloseButton={false}
            className={`${width || ""} max-h-[calc(100vh-60px)] flex flex-col p-0 overflow-hidden`}
            style={width ? undefined : { maxWidth: typeof size === "string" ? size : undefined }}
            aria-label={title === undefined || title === null ? "Dialog" : undefined}
        >
            {title !== undefined && title !== null && (
                <div className="flex items-center justify-between px-5 py-4 shrink-0 border-b border-base-100">
                    {/* react-aria-components' Dialog only auto-derives
                    aria-labelledby from a Heading with slot="title" - a plain
                    <h3> looked identical but still tripped its a11y warning
                    on every render regardless of visible title text. */}
                    <Heading slot="title" className="text-base font-semibold text-title-50">{title}</Heading>
                    <button
                        onClick={onClose}
                        className="shrink-0 rounded-lg p-1.5 text-text-100 hover:bg-background-soft-50"
                        aria-label="Close"
                    >
                        <CloseIcon />
                    </button>
                </div>
            )}
            <div className={noPadding ? "flex-1 min-h-0 overflow-hidden flex flex-col" : "flex-1 min-h-0 overflow-y-auto p-5"}>
                {children}
            </div>
        </TgDialog>
    );
}

function CloseIcon() {
    return (
        <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
        </svg>
    );
}
