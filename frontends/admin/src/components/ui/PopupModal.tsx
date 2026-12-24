"use client";

import { Dialog as TgDialog } from "@/components/tailgrids/core/dialog";

export interface PopupModalProps {
    opened: boolean;
    onClose: () => void;
    title?: React.ReactNode;
    size?: "sm" | "md" | "lg" | "xl" | string;
    children: React.ReactNode;
    /** Body gets no padding, for modals that manage their own scroll area/footer. */
    noPadding?: boolean;
    /** "drawer" docks the panel to the right edge at full height - use for record-detail views. */
    placement?: "center" | "drawer";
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

const DRAWER_WIDTH: Record<string, number> = { sm: 440, md: 560, lg: 720, xl: 900 };

/** Real TailGrid Dialog (react-aria-components Modal+Dialog) - keeps the old
 * opened/onClose/title/size/noPadding API so call sites don't change. */
export function PopupModal({ opened, onClose, title, size = "md", children, noPadding = false, placement = "center" }: PopupModalProps) {
    const isDrawer = placement === "drawer";
    const presetWidth = SIZE_MAP[size];
    // Custom pixel/size strings (e.g. "1300px") used to fall back to a
    // max-width-only inline style - same flex-item shrink-to-content bug as
    // the named sizes above (see comment), just unfixed for this path: while
    // a modal's content was still loading (a lone spinner), it had nothing to
    // stretch the flex item out to max-width, so it rendered tiny until real
    // content arrived. Force an explicit width here too. Can't use a
    // Tailwind w-[${size}] arbitrary-value class here - Tailwind's JIT scans
    // source text statically, so a template-literal class name never gets
    // generated; inline style is the only way to apply a runtime value.
    const isCustomSize = !presetWidth && typeof size === "string" && size !== "sm" && size !== "md" && size !== "lg" && size !== "xl";

    return (
        <TgDialog
            isOpen={opened}
            onOpenChange={(next) => { if (!next) onClose(); }}
            showCloseButton={false}
            overlayClassName={isDrawer ? "items-stretch justify-end p-0" : undefined}
            modalClassName={isDrawer ? "h-full" : undefined}
            className={isDrawer ? "sheet-panel h-full max-w-full max-h-none rounded-none rounded-l-2xl flex flex-col p-0 overflow-hidden" : `${presetWidth || ""} ${isCustomSize ? "max-w-[calc(100%-2rem)]" : ""} max-h-[calc(100vh-60px)] flex flex-col p-0 overflow-hidden`}
            style={isDrawer ? { width: `min(${isCustomSize ? size : `${DRAWER_WIDTH[size] ?? 560}px`}, 100vw)` } : isCustomSize ? { width: size } : undefined}
        >
            {title !== undefined && title !== null && (
                <div className="flex items-center justify-between px-4 py-3 shrink-0 border-b border-base-100">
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
            <div className={noPadding ? "flex-1 min-h-0 overflow-hidden flex flex-col" : "flex-1 min-h-0 overflow-y-auto thin-scrollbar p-4"}>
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
