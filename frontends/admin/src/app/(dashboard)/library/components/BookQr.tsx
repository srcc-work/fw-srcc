"use client";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { PrintSheet } from "@/components/PrintSheet";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { useAdminAction } from "@/hooks/useAdminApi";
import { fmtDate } from "@/lib/format";
import type { LibraryBook } from "./BookFormModal";

/** One sticker per copy. Scanning it with any phone camera opens the book at the desk below. */
export function BookLabels({ books, onDone }: { books: LibraryBook[]; onDone: () => void }) {
    return (
        <PrintSheet onDone={onDone}>
            <div className="grid grid-cols-3 gap-3">
                {books.flatMap((b) => Array.from({ length: b.totalCopies }, (_, i) => (
                    <div key={`${b.id}-${i}`} className="flex break-inside-avoid items-center gap-3 rounded border border-[#11224E] p-2.5 text-[#11224E]">
                        <QRCodeSVG value={`${window.location.origin}/library?book=${b.id}`} size={72} fgColor="#11224E" />
                        <div className="min-w-0 text-xs"><p className="line-clamp-3 font-bold">{b.title}</p><p>{b.author}</p><p>SRCC Library</p></div>
                    </div>
                )))}
            </div>
        </PrintSheet>
    );
}

export interface OpenIssue { id: string; studentName: string; dueAt: string }

/** What the librarian sees after scanning a book: give it out, or take a copy back. */
export function BookDesk({ book, issues, students, onClose, onChanged }: { book: LibraryBook; issues: OpenIssue[]; students: { value: string; label: string }[]; onClose: () => void; onChanged: () => void }) {
    const { run, busy } = useAdminAction();
    const [studentId, setStudentId] = useState<string | null>(null);
    return (
        <Modal opened onClose={onClose} title={book.title} size="sm">
            <div className="flex flex-col gap-5">
                <p className="text-sm">{book.availableCopies} of {book.totalCopies} copies in the library</p>
                {book.availableCopies > 0 && (
                    <div className="flex flex-col gap-3">
                        <Select label="Give to" placeholder="Choose a student" data={students} value={studentId} onChange={setStudentId} />
                        <Button loading={!!busy} disabled={!studentId} onClick={async () => { if (await run("POST", "/admin/library/issue", { bookId: book.id, studentId }, "Book issued.")) { onChanged(); onClose(); } }}>Issue book</Button>
                    </div>
                )}
                {issues.length > 0 && (
                    <div>
                        <p className="mb-1 text-sm font-semibold">Out with</p>
                        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                            {issues.map((i) => (
                                <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                                    <span><strong>{i.studentName}</strong><br />Due {fmtDate(i.dueAt)}</span>
                                    <Button size="sm" variant="outline" disabled={!!busy} onClick={async () => { if (await run("POST", `/admin/library/issues/${i.id}/return`, {}, "Book returned.")) { onChanged(); onClose(); } }}>Return</Button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </Modal>
    );
}
