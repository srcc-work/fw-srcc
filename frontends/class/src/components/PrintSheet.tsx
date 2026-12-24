"use client";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Mount to print `children` alone on the page; `onDone` fires when the print
 * dialog closes. The rest of the app is hidden by the print rules in globals.css. */
export function PrintSheet({ children, onDone }: { children: ReactNode; onDone: () => void }) {
    useEffect(() => {
        const done = () => onDone();
        window.addEventListener("afterprint", done);
        // Give images (photos, logo) a moment to load before the dialog opens.
        const timer = setTimeout(() => window.print(), 400);
        return () => { clearTimeout(timer); window.removeEventListener("afterprint", done); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return createPortal(<div className="print-sheet">{children}</div>, document.body);
}
