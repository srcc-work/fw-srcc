"use client";
// Identical in teach, class and admin: change all three.
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight } from "@tailgrids/icons";
import { Mascot, type MascotPose } from "@/components/mascot/Mascot";
import { groupForPath, groupItems, isActivePath } from "@/components/nav/navConfig";
import { nextScreen, openTokens, screenInUrl, writeScreen } from "@/hooks/useScreen";
import { useConfirm } from "./ConfirmProvider";
import { PopupModal } from "./PopupModal";

export interface ModalProps {
    opened: boolean;
    onClose: () => void;
    title?: ReactNode;
    /** One line under the title: what this screen is for. */
    description?: ReactNode;
    size?: "sm" | "md" | "lg" | "xl" | string;
    children: ReactNode;
    /** The content brings its own padding. */
    noPadding?: boolean;
    placement?: "center" | "drawer" | "sheet";
}

/** Where screens are drawn: the last child of the portal's `main`. While it holds a screen, the page behind it is hidden but keeps its state. */
export const ScreenSlot = () => <div id="screen-slot" className="screen-slot" />;

/**
 * One action, one screen. Inside a portal this fills the page: own address, Back button, breadcrumb, and a
 * question before typed text is lost. Where there is no portal around it (a live class, the replay player)
 * it stays a pop-up, because leaving the page would end the call.
 */
export function Modal(props: ModalProps) {
    if (!props.opened) return null;
    const slot = typeof document === "undefined" ? null : document.getElementById("screen-slot");
    if (slot) return createPortal(<Screen {...props} slot={slot} />, slot);
    const { description: _description, ...popup } = props;
    return <PopupModal {...(popup as React.ComponentProps<typeof PopupModal>)} />;
}

interface Open { token: string; path: string; pushed: boolean; leaving: boolean }
const stack: Open[] = [];

const WIDTH: Record<string, string> = { sm: "max-w-[640px]", md: "max-w-[820px]", lg: "max-w-[1040px]", xl: "max-w-[1216px]" };

const poseFor = (title: unknown): MascotPose => {
    const t = typeof title === "string" ? title.toLowerCase() : "";
    if (/cancel|delete|ban|suspend|turn off|remove/.test(t)) return "lost";
    if (/password|sign-in/.test(t)) return "hide";
    if (/scan|search|review|application/.test(t)) return "search";
    if (/^(new|add|create|issue|ask|generate|rate)/.test(t)) return "point";
    return "read";
};

function Screen({ onClose, title, description, size = "md", children, noPadding, slot }: ModalProps & { slot: HTMLElement }) {
    const pathname = usePathname(), router = useRouter(), confirm = useConfirm();
    const address = useSearchParams().get("screen");
    const box = useRef<HTMLElement>(null), heading = useRef<HTMLHeadingElement>(null);
    const me = useRef<Open | null>(null);
    const close = useRef(onClose);
    const typed = useRef(new Map<HTMLInputElement | HTMLTextAreaElement, string>());
    useEffect(() => { close.current = onClose; });

    const unsaved = () => [...typed.current].some(([el, before]) => el.isConnected && el.value !== before);
    const mayLeave = async () => !unsaved() || confirm({ title: "Leave without saving?", message: "What you typed on this screen has not been saved.", confirmLabel: "Leave", danger: true });

    // Take an address, go to the top, and put everything back when the screen closes.
    useLayoutEffect(() => {
        const named = nextScreen.token && nextScreen.token === screenInUrl() ? nextScreen.token : null;
        nextScreen.token = null;
        const mine: Open = { token: named ?? openTokens.findLast((t) => !stack.some((s) => s.token === t)) ?? `details${stack.length ? `-${stack.length + 1}` : ""}`, path: window.location.pathname, pushed: !named || nextScreen.pushed, leaving: false };
        if (!named) writeScreen(mine.token, "push");
        stack.push(mine);
        me.current = mine;
        const main = slot.closest("main"), top = main?.scrollTop ?? 0, from = document.activeElement as HTMLElement | null;
        main?.scrollTo(0, 0);
        if (!box.current?.contains(document.activeElement)) heading.current?.focus({ preventScroll: true });
        return () => {
            const at = stack.indexOf(mine);
            if (at >= 0) stack.splice(at, 1);
            if (window.location.pathname === mine.path && screenInUrl() === mine.token) writeScreen(stack.at(-1)?.token ?? null, "replace");
            if (window.location.pathname === mine.path) { main?.scrollTo(0, top); from?.focus?.({ preventScroll: true }); }
        };
    }, [slot]);

    // The address moved on (browser Back, or a menu link to this same page): close, or ask first.
    useEffect(() => {
        const mine = me.current;
        if (!mine || window.location.pathname !== mine.path) return;
        const token = screenInUrl();
        if (stack.slice(stack.indexOf(mine)).some((s) => s.token === token)) return;
        const leave = () => {
            close.current();
            // Something is being saved and the screen refused to close: give it its address back.
            setTimeout(() => { if (stack.includes(mine) && screenInUrl() !== mine.token && window.location.pathname === mine.path) { mine.leaving = false; writeScreen(mine.token, "push"); } }, 150);
        };
        if (mine.leaving || !unsaved()) { leave(); return; }
        writeScreen(mine.token, "push");
        mayLeave().then((yes) => { if (yes) { mine.leaving = true; close.current(); } });
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the address changes
    }, [address]);

    // Links and closing the tab also ask before typed text is lost.
    useEffect(() => {
        const onClick = (e: MouseEvent) => {
            const link = (e.target as HTMLElement).closest?.<HTMLAnchorElement>("a[href]");
            if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || link.target === "_blank" || link.hasAttribute("download") || link.origin !== window.location.origin || !unsaved()) return;
            e.preventDefault();
            e.stopPropagation();
            mayLeave().then((yes) => { if (yes) { typed.current.clear(); router.push(link.pathname + link.search); } });
        };
        const onUnload = (e: BeforeUnloadEvent) => { if (unsaved()) e.preventDefault(); };
        document.addEventListener("click", onClick, true);
        window.addEventListener("beforeunload", onUnload);
        return () => { document.removeEventListener("click", onClick, true); window.removeEventListener("beforeunload", onUnload); };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reads refs
    }, []);

    const back = async () => {
        if (!(await mayLeave())) return;
        const mine = me.current;
        if (mine) mine.leaving = true;
        // Going back in the browser's history closes the screen through the address, without leaving a dead entry behind.
        if (mine?.pushed && screenInUrl() === mine.token) window.history.back(); else close.current();
    };

    const group = groupForPath(pathname);
    const page = groupItems(group).find((i) => isActivePath(pathname, i.href));
    const crumb = "truncate text-white/70";
    return (
        <section ref={box} data-screen role="region" aria-label={typeof title === "string" ? title : page?.label ?? "Details"} className="screen"
            onFocusCapture={(e) => {
                const el = e.target;
                if ((el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !["checkbox", "radio", "button", "search", "file"].includes(el.type) && !/^search/i.test(el.placeholder))) && !typed.current.has(el)) typed.current.set(el, el.value);
            }}>
            <header className="screen-band">
                <div className={`mx-auto flex w-full items-end justify-between gap-6 ${WIDTH[size] ?? WIDTH.lg}`}>
                    <div className="min-w-0 pb-6">
                        <div className="flex min-w-0 items-center gap-3">
                            <button type="button" onClick={back} className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-white/30 pl-2.5 pr-3.5 text-sm font-semibold text-white transition-colors hover:border-white hover:bg-white/10"><ArrowLeft size={17} /> Back</button>
                            <p className="flex min-w-0 items-center gap-1.5 text-[13px]"><span className={`${crumb} hidden sm:block`}>{group.label}</span>{page && page.label !== group.label && <><ChevronRight size={13} className="hidden shrink-0 text-white/40 sm:block" /><span className={crumb}>{page.label}</span></>}</p>
                        </div>
                        <h1 ref={heading} tabIndex={-1} className="mt-4 break-words text-[1.75rem] font-black leading-tight tracking-tight text-white outline-none sm:text-[2.125rem]">{title ?? page?.label ?? "Details"}</h1>
                        {description && <p className="mt-1.5 max-w-xl text-sm text-white/75">{description}</p>}
                    </div>
                    <Mascot pose={poseFor(title)} size={108} onNavy className="mb-[-6px] mr-2 hidden sm:block" />
                </div>
            </header>
            <div className="screen-sheet">
                <div className={`raise screen-card mx-auto w-full ${WIDTH[size] ?? WIDTH.lg} ${noPadding ? "flush" : "p-5 sm:p-8"}`}>{children}</div>
            </div>
        </section>
    );
}
