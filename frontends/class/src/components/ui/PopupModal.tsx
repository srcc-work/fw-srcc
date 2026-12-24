"use client";

import { Dialog, Heading, Modal as AriaModal, ModalOverlay } from "react-aria-components";

export interface PopupModalProps {
    opened: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    size?: "sm" | "md" | "lg" | "xl" | string;
    children: React.ReactNode;
    /** Body gets no padding, for modals that manage their own scroll area/footer. */
    noPadding?: boolean;
}

const SHEET_WIDTH: Record<string, string> = {
    sm: "w-[420px]",
    md: "w-[520px]",
    lg: "w-[720px]",
    xl: "w-[960px]",
};

/** Right-anchored sheet (react-aria Modal + Dialog): full height, slides in from
 * the edge, flat header strip with a text "Close" control. Keeps the old
 * opened/onClose/title/size/noPadding API so call sites don't change. */
export function PopupModal({ opened, onClose, title, size = "md", children, noPadding = false }: PopupModalProps) {
    const width = SHEET_WIDTH[size] ?? "w-[520px]";

    return (
        <ModalOverlay
            isOpen={opened}
            onOpenChange={(next) => {
                if (!next) onClose();
            }}
            isDismissable
            className="fixed inset-0 z-50 flex justify-end bg-[#11224E]/40 transition-opacity data-[entering]:opacity-0 data-[exiting]:opacity-0"
        >
            <AriaModal className="h-full max-w-full outline-none transition-transform duration-200 data-[entering]:translate-x-full data-[exiting]:translate-x-full">
                <Dialog
                    aria-label={title === undefined || title === null ? "Panel" : undefined}
                    className={`${width} flex h-full max-w-full flex-col border-l border-slate-200 bg-white outline-none dark:border-slate-800 dark:bg-slate-900`}
                >
                    {title !== undefined && title !== null && (
                        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                            {/* Heading slot="title" wires aria-labelledby for react-aria. */}
                            <Heading slot="title" className="min-w-0 truncate text-lg font-semibold text-[#11224E] dark:text-white">
                                {title}
                            </Heading>
                            <button
                                type="button"
                                onClick={onClose}
                                className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-[#11224E] hover:text-[#11224E] dark:border-slate-700 dark:text-slate-300"
                            >
                                Close
                            </button>
                        </header>
                    )}
                    <div className={noPadding ? "flex min-h-0 flex-1 flex-col overflow-hidden" : "min-h-0 flex-1 overflow-y-auto p-6"}>
                        {children}
                    </div>
                </Dialog>
            </AriaModal>
        </ModalOverlay>
    );
}
