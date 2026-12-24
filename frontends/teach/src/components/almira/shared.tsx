"use client";
// Identical in teach and admin: change both.
import { useCallback, useRef, useState } from "react";
import { BoxArchive1, FileFormatPdf, FileImage, FileText, FileVideo, Folder1, Globe2, Newspaper, Search1, Table2 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { usePortalToken } from "@/hooks/usePortalToken";

export interface AlmiraItem {
    id: string; parentId: string | null; kind: "FOLDER" | "FILE" | "LINK"; name: string; mime: string | null; size: number; url: string | null; note: string | null; starred: boolean;
    expiresOn: string | null; trashedAt: string | null; createdAt: string; updatedAt: string; ownerName: string; inside: number; shares: number; mine: boolean;
}
export interface AlmiraList {
    items: AlmiraItem[]; total: number; usage: { used: number; limit: number; maxFile: number }; files: number; expiring: number; requests: number;
    trail: { id: string; name: string }[]; folderMine: boolean;
}
export interface AlmiraOptions { people: { id: string; name: string; role: string }[]; batches: { id: string; name: string }[]; folders: { id: string; name: string; parentId: string | null }[] }

export const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.gif,.heic,.doc,.docx,.odt,.rtf,.txt,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.odp,.mp3,.m4a,.wav,.mp4,.webm,.mov,.zip";
export const TYPES = [{ value: "PDF", label: "PDF" }, { value: "DOCUMENT", label: "Word and text" }, { value: "SHEET", label: "Excel" }, { value: "SLIDES", label: "PowerPoint" }, { value: "IMAGE", label: "Pictures" }, { value: "MEDIA", label: "Audio and video" }, { value: "LINK", label: "Links" }, { value: "OTHER", label: "ZIP" }];

export function fileSize(bytes: number) {
    if (bytes < 1024) return `${bytes} bytes`;
    if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(bytes < 10 * 1024 ** 2 ? 1 : 0)} MB`;
    return `${+(bytes / 1024 ** 3).toFixed(1)} GB`;
}

export function ItemIcon({ item, size = 18 }: { item: Pick<AlmiraItem, "kind" | "mime">; size?: number }) {
    const m = item.mime ?? "";
    const Icon = item.kind === "FOLDER" ? Folder1 : item.kind === "LINK" ? Globe2 : m === "application/pdf" ? FileFormatPdf : m.startsWith("image/") ? FileImage : /^(video|audio)\//.test(m) ? FileVideo
        : /sheet|excel|csv/.test(m) ? Table2 : /presentation|powerpoint/.test(m) ? Newspaper : m === "application/zip" ? BoxArchive1 : FileText;
    return <Icon size={size} />;
}
export const Tile = ({ item, className = "size-10" }: { item: Pick<AlmiraItem, "kind" | "mime">; className?: string }) => (
    <span className={`flex shrink-0 items-center justify-center rounded-xl text-white ${item.kind === "FOLDER" ? "bg-[#F87B1B]" : "bg-[#11224E] dark:bg-slate-700"} ${className}`}><ItemIcon item={item} /></span>
);

/** Days until a date runs out; negative when it already has. */
export const daysLeft = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00`) - new Date().setHours(0, 0, 0, 0)) / 86_400_000);

export interface Upload { key: number; name: string; percent: number; state: "WAITING" | "SENDING" | "DONE" | "FAILED"; error?: string; retry?: () => void }

const put = (url: string, file: File, type: string, onPercent: (n: number) => void) => new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", type);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onPercent(Math.round((e.loaded * 100) / e.total)); };
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error("The file could not be sent. Please try again.")));
    xhr.onerror = () => reject(new Error("The connection was lost while sending."));
    xhr.send(file);
});

/** Sends files one after another and reports each one. `onSaved` runs after every file that is kept. */
export function useAlmiraUpload(onSaved?: (item: { id: string; name: string }) => void) {
    const token = usePortalToken();
    const [uploads, setUploads] = useState<Upload[]>([]);
    const next = useRef(1), chain = useRef(Promise.resolve()), saved = useRef(onSaved);
    saved.current = onSaved;
    const patch = (key: number, p: Partial<Upload>) => setUploads((all) => all.map((u) => (u.key === key ? { ...u, ...p } : u)));

    const send = useCallback((files: File[], parentId: string | null) => {
        const jobs = files.map((file) => ({ file, key: next.current++ }));
        setUploads((all) => [...all.filter((u) => u.state !== "DONE"), ...jobs.map(({ file, key }) => ({ key, name: file.name, percent: 0, state: "WAITING" as const }))]);
        const run = async (file: File, key: number) => {
            patch(key, { state: "SENDING", percent: 0, error: undefined, retry: undefined });
            let accepted = false; // a file that is too big or of the wrong kind is refused every time
            try {
                const to = await apiFetch("/almira/upload-url", token, { method: "POST", body: JSON.stringify({ name: file.name, size: file.size, parentId }) });
                accepted = true;
                await put(to.uploadUrl, file, to.contentType, (percent) => patch(key, { percent }));
                const res = await apiFetch("/almira/files", token, { method: "POST", body: JSON.stringify({ name: file.name, path: to.path, parentId }) });
                patch(key, { state: "DONE", percent: 100 });
                saved.current?.(res.item);
            } catch (err: any) {
                patch(key, { state: "FAILED", error: err.message || "The file could not be sent.", retry: accepted || !navigator.onLine || /fetch/i.test(err.message ?? "") ? () => { chain.current = chain.current.then(() => run(file, key)); } : undefined });
            }
        };
        for (const { file, key } of jobs) chain.current = chain.current.then(() => run(file, key));
    }, [token]);

    return { uploads, send, clear: () => setUploads((all) => all.filter((u) => u.state === "WAITING" || u.state === "SENDING")), sending: uploads.some((u) => u.state === "WAITING" || u.state === "SENDING") };
}

/** Tick people or batches from a list, with search once it is long. */
export function PickList({ label, items, chosen, onChange, empty }: { label: string; items: { id: string; name: string; hint?: string }[]; chosen: string[]; onChange: (ids: string[]) => void; empty: string }) {
    const [q, setQ] = useState("");
    const shown = items.filter((i) => `${i.name} ${i.hint ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
    return (
        <fieldset className="min-w-0">
            <legend className="mb-1.5 text-sm font-medium">{label}{chosen.length > 0 && <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">{chosen.length} chosen</span>}</legend>
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                {items.length > 6 && (
                    <label className="flex items-center gap-2 border-b border-slate-200 px-3 dark:border-slate-700"><Search1 size={15} className="shrink-0 text-slate-400" /><span className="sr-only">Search {label.toLowerCase()}</span>
                        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-10 w-full bg-transparent text-sm outline-none" /></label>
                )}
                <ul className="thin-scrollbar max-h-60 overflow-y-auto py-1">
                    {shown.map((i) => (
                        <li key={i.id}><label className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm hover:bg-slate-50 dark:hover:bg-white/5">
                            <input type="checkbox" className="size-4 shrink-0 accent-[#11224E] dark:accent-[#F87B1B]" checked={chosen.includes(i.id)} onChange={(e) => onChange(e.target.checked ? [...chosen, i.id] : chosen.filter((c) => c !== i.id))} />
                            <span className="min-w-0 flex-1 break-words">{i.name}</span>{i.hint && <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">{i.hint}</span>}
                        </label></li>
                    ))}
                    {shown.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 dark:text-slate-400">{items.length ? "Nothing matches." : empty}</li>}
                </ul>
            </div>
        </fieldset>
    );
}
