"use client";

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { ConfirmModal } from "./ConfirmModal";

interface Question { title: string; message: string; confirmLabel: string; danger?: boolean }

const Ask = createContext<(q: Question) => Promise<boolean>>(async () => false);

/** `if (!(await confirm({ ... }))) return;` replaces the browser's own confirm box. */
export const useConfirm = () => useContext(Ask);

export function ConfirmProvider({ children }: { children: ReactNode }) {
    const [question, setQuestion] = useState<Question | null>(null);
    const [open, setOpen] = useState(false);
    const answer = useRef<(yes: boolean) => void>(() => {});

    const ask = useCallback((q: Question) => new Promise<boolean>((resolve) => {
        answer.current(false);
        answer.current = resolve;
        setQuestion(q);
        setOpen(true);
    }), []);
    const reply = (yes: boolean) => { setOpen(false); answer.current(yes); answer.current = () => {}; };

    return (
        <Ask.Provider value={ask}>
            {children}
            <ConfirmModal
                opened={open}
                onClose={() => reply(false)}
                onConfirm={() => reply(true)}
                title={question?.title}
                message={question?.message ?? ""}
                confirmLabel={question?.confirmLabel}
                danger={question?.danger ?? true}
            />
        </Ask.Provider>
    );
}
