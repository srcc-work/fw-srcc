"use client";

import { useEffect, useRef } from "react";

/** Closes a popover/menu on outside click or Escape - the one bit of
 * interaction logic Mantine's Popover/Menu used to handle for us. */
export function useDismissable<T extends HTMLElement = HTMLDivElement>(onDismiss: () => void) {
    const ref = useRef<T>(null);
    useEffect(() => {
        const onPointerDown = (e: PointerEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) onDismiss();
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") onDismiss();
        };
        document.addEventListener("pointerdown", onPointerDown);
        document.addEventListener("keydown", onKeyDown);
        return () => {
            document.removeEventListener("pointerdown", onPointerDown);
            document.removeEventListener("keydown", onKeyDown);
        };
    }, [onDismiss]);
    return ref;
}
