"use client";

import { Dialog as AriaDialog, Modal as AriaModal, ModalOverlay as AriaModalOverlay } from "react-aria-components";
import { Dialog as TgDialog } from "@/components/tailgrids/core/dialog";

export interface PopupModalProps {
    opened: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    size?: "sm" | "md" | "lg" | "xl" | string;
    children: React.ReactNode;
    /** Body gets no padding, for modals that manage their own scroll area/footer. */
    noPadding?: boolean;
    /** "sheet" (default for md/lg/xl): right-hand side sheet on desktop, bottom
     * sheet on phones. "center": classic centered dialog (default for sm,
     * i.e. short confirmations). */
    placement?: "sheet" | "center";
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

const SHEET_WIDTH: Record<string, string> = {
    md: "sm:w-[520px]",
    lg: "sm:w-[640px]",
    xl: "sm:w-[820px]",
};

/** Modal API is unchanged (opened/onClose/title/size/noPadding). Sheets are
 * built on react-aria-components (focus trap, Esc, scroll lock); center
 * dialogs stay on the real TailGrid Dialog. */
export function PopupModal({ opened, onClose, title, size = "md", children, noPadding = false, placement }: PopupModalProps) {
    const mode = placement ?? (size === "sm" || !SHEET_WIDTH[size] ? "center" : "sheet");

    if (mode === "sheet") {
        return (
            <AriaModalOverlay
                isOpen={opened}
                onOpenChange={(next) => {
                    if (!next) onClose();
                }}
                isDismissable
                className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#11224E]/50"
            >
                <AriaModal className="outline-none w-full sm:w-auto max-h-[92vh] sm:max-h-none sm:h-full">
                    <AriaDialog
                        aria-label={typeof title === "string" ? title : "Panel"}
                        className={`sheet-panel outline-none flex flex-col bg-white dark:bg-slate-900 w-full max-h-[92vh] rounded-t-2xl sm:rounded-none sm:h-full sm:max-h-none sm:border-l border-slate-200 dark:border-slate-800 ${SHEET_WIDTH[size]}`}
                    >
                        {title !== undefined && title !== null && (
                            <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 shrink-0 border-b border-slate-200 dark:border-slate-800">
                                <h3 className="text-lg font-bold text-[#11224E] dark:text-white leading-snug min-w-0">{title}</h3>
                                <button
                                    onClick={onClose}
                                    className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                                    aria-label="Close"
                                >
                                    <CloseIcon />
                                </button>
                            </div>
                        )}
                        <div className={noPadding ? "flex-1 min-h-0 overflow-hidden flex flex-col" : "flex-1 min-h-0 overflow-y-auto p-6"}>
                            {children}
                        </div>
                    </AriaDialog>
                </AriaModal>
            </AriaModalOverlay>
        );
    }

    const width = SIZE_MAP[size] ?? "";
    return (
        <TgDialog
            isOpen={opened}
            onOpenChange={(next) => { if (!next) onClose(); }}
            showCloseButton={false}
            className={`${width || ""} max-h-[calc(100vh-60px)] flex flex-col p-0 overflow-hidden`}
            style={width ? undefined : { maxWidth: typeof size === "string" ? size : undefined }}
        >
            {title !== undefined && title !== null && (
                <div className="flex items-center justify-between px-5 py-4 shrink-0 border-b border-base-100">
                    <h3 className="text-base font-semibold text-title-50">{title}</h3>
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
