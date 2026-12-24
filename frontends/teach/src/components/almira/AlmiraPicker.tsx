"use client";
// Identical in teach and admin: change both.
import { useRef, useState } from "react";
import { ChevronRight, Upload1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { LIST, ListCard, ROW } from "@/components/ui/ListCard";
import { Modal } from "@/components/ui/Modal";
import { usePagedList } from "@/hooks/usePortalApi";
import { ACCEPT, fileSize, Tile, useAlmiraUpload, type AlmiraItem, type AlmiraList } from "./shared";

/** Choose one file from the Almira, or add one from the computer and use that. */
export function AlmiraPicker({ title, description, only, onPick, onClose }: { title: string; description?: string; only?: "PDF"; onPick: (file: Pick<AlmiraItem, "id" | "name">) => Promise<unknown> | void; onClose: () => void }) {
    const [folder, setFolder] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const list = usePagedList<AlmiraList>("/almira", { folder, type: only }, 12);
    const input = useRef<HTMLInputElement>(null);
    const pick = async (file: Pick<AlmiraItem, "id" | "name">) => { setBusy(true); try { await onPick(file); } finally { setBusy(false); } };
    const { uploads, send, sending } = useAlmiraUpload(pick);
    const failed = uploads.find((u) => u.state === "FAILED");
    // Links cannot be attached, and folders only help to find a file.
    const rows = list.data?.items.filter((i) => i.kind !== "LINK") ?? [];
    return (
        <Modal opened onClose={onClose} title={title} description={description} size="md">
            <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <nav aria-label="Folder" className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
                        <button type="button" onClick={() => setFolder(null)} className="rounded px-1.5 py-1 font-semibold text-[#11224E] hover:bg-slate-100 dark:text-white dark:hover:bg-white/5">Almira</button>
                        {folder && list.data?.trail.map((t) => <span key={t.id} className="flex min-w-0 items-center gap-1"><ChevronRight size={13} className="shrink-0 text-slate-400" /><button type="button" onClick={() => setFolder(t.id)} className="truncate rounded px-1.5 py-1 hover:bg-slate-100 dark:hover:bg-white/5">{t.name}</button></span>)}
                    </nav>
                    <input ref={input} type="file" accept={only === "PDF" ? ".pdf" : ACCEPT} className="hidden" aria-label="File from this computer" onChange={(e) => { const f = e.target.files?.[0]; if (f) send([f], folder); e.target.value = ""; }} />
                    <Button size="sm" variant="outline" leftSection={<Upload1 size={15} />} loading={sending} disabled={busy} onClick={() => input.current?.click()}>Add from this computer</Button>
                </div>
                {failed && <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">{failed.error}</p>}
                <ListCard list={list} placeholder="Search files" empty={<EmptyState title={only ? "No PDF files here" : "No files here"} description="Add one from this computer, and it stays in your Almira for next time." />}>
                    <ul className={LIST}>
                        {rows.map((i) => (
                            <li key={i.id} className={ROW}>
                                <Tile item={i} className="size-9" />
                                <span className="min-w-0 flex-1"><span className="block break-words text-sm font-semibold">{i.name}</span><span className="text-xs text-slate-500 dark:text-slate-400">{i.kind === "FOLDER" ? `${i.inside} inside` : fileSize(i.size)}</span></span>
                                {i.kind === "FOLDER" ? <Button size="xs" variant="outline" aria-label={`Open ${i.name}`} onClick={() => setFolder(i.id)}>Open</Button> : <Button size="xs" disabled={busy || sending} aria-label={`Use ${i.name}`} onClick={() => pick(i)}>Use this</Button>}
                            </li>
                        ))}
                        {rows.length === 0 && <li className="px-5 py-6 text-sm text-slate-500 dark:text-slate-400">Only links on this page. Choose another page or folder.</li>}
                    </ul>
                </ListCard>
            </div>
        </Modal>
    );
}
