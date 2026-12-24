"use client";
// Identical in teach and admin: change both.
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BoxArchive1, CalendarTime, ChevronRight, Clouds, FolderPlus, Globe2, Pencil1, ShareNodes, StarFat, StarIcon, Trash1, Upload1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/FormFields";
import { LIST, ListCard, ROW } from "@/components/ui/ListCard";
import { RecordForm } from "@/components/ui/RecordForm";
import { StatGrid, StatTile } from "@/components/ui/StatTile";
import { Page, Tabs } from "@/components/workspace/Page";
import { usePagedList, usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { useScreen } from "@/hooks/useScreen";
import { fmtDate } from "@/lib/format";
import { FileRequests } from "./FileRequests";
import { EditScreen, Expiry, MoveScreen, PreviewScreen, ShareScreen } from "./ItemScreens";
import { ACCEPT, fileSize, Tile, TYPES, useAlmiraUpload, type AlmiraItem, type AlmiraList } from "./shared";

const VIEWS = ["FILES", "SHARED", "STARRED", "RECENT", "EXPIRING", "REQUESTS", "BIN"];
const EMPTY: Record<string, { title: string; description: string }> = {
    SHARED: { title: "Nothing shared with you", description: "Files and folders that colleagues share with you appear here." },
    STARRED: { title: "No starred files", description: "Press the star on what you open often." },
    RECENT: { title: "No files yet", description: "The files you add last are listed first here." },
    EXPIRING: { title: "Nothing with an end date", description: "Set Valid until on a licence, agreement or ID, and you are reminded before it runs out." },
    BIN: { title: "The bin is empty", description: "Deleted files wait here for 30 days, so a mistake can be undone." },
};

/** The Almira: a private cupboard for files, with sharing, reminders and file requests. */
export function AlmiraBoard() {
    const params = useSearchParams(), router = useRouter(), pathname = usePathname();
    const folder = params.get("folder"), asked = params.get("view") ?? "FILES", view = VIEWS.includes(asked) ? asked : "FILES";
    const go = (to: { view?: string; folder?: string | null }) => {
        const q = new URLSearchParams();
        if (to.view && to.view !== "FILES") q.set("view", to.view);
        if (to.folder) q.set("folder", to.folder);
        router.push(pathname + (q.size ? `?${q}` : ""));
    };
    const [previewing, setPreviewing] = useScreen<string | null>("file", null, (id) => id);
    const { data: top, mutate } = usePortalData<AlmiraList>("/almira?size=1");
    const used = top?.usage.used ?? 0, limit = top?.usage.limit ?? 1, percent = Math.min(100, (used * 100) / limit);
    const [version, setVersion] = useState(0);
    const changed = () => { mutate(); setVersion((v) => v + 1); };
    return (
        <Page>
            <StatGrid>
                <StatTile label="Space used" value={top ? fileSize(used) : ""} hint={top ? `of ${fileSize(limit)}` : " "} icon={<Clouds />}>
                    <span role="progressbar" aria-label="Space used" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} className="mt-3 block h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className={`block h-full rounded-full ${percent > 90 ? "bg-red-600" : "bg-[#F87B1B]"}`} style={{ width: `${used ? Math.max(1.5, percent) : 0}%` }} /></span>
                </StatTile>
                <StatTile label="Files and links" value={top?.files ?? 0} hint="Only you see them until you share" icon={<BoxArchive1 />} />
                <StatTile label="Run out within 30 days" value={top?.expiring ?? 0} hint="Licences, agreements, IDs" icon={<CalendarTime />} onClick={() => go({ view: "EXPIRING" })} />
            </StatGrid>
            <Tabs label="Show" value={folder ? "" : view} onChange={(v) => go({ view: v })} items={[
                { value: "FILES", label: "My files" }, { value: "SHARED", label: "Shared with me" }, { value: "REQUESTS", label: "File requests", count: top?.requests || undefined }, { value: "STARRED", label: "Starred" }, { value: "RECENT", label: "Recent" }, { value: "EXPIRING", label: "End dates" }, { value: "BIN", label: "Bin" }]} />
            {view === "REQUESTS" && !folder ? <FileRequests onOpen={setPreviewing} /> : <Shelf key={`${view}-${folder}`} view={view} folder={folder} version={version} go={go} onChanged={changed} onOpen={setPreviewing} previewing={previewing} closePreview={() => setPreviewing(null)} />}
            {view === "REQUESTS" && !folder && previewing && <PreviewScreen id={previewing} onClose={() => setPreviewing(null)} />}
        </Page>
    );
}

function Shelf({ view, folder, version, go, onChanged, onOpen, previewing, closePreview }: { view: string; folder: string | null; version: number; go: (to: { view?: string; folder?: string | null }) => void; onChanged: () => void; onOpen: (id: string) => void; previewing: string | null; closePreview: () => void }) {
    const [type, setType] = useState<string | null>(null);
    const list = usePagedList<AlmiraList>("/almira", folder ? { folder, type } : { view, type }, 30);
    const byId = (id: string) => list.data?.items.find((i) => i.id === id);
    const [sharing, setSharing] = useScreen<AlmiraItem | null>("share", null, byId);
    const [editing, setEditing] = useScreen<AlmiraItem | null>("details", null, byId);
    const [moving, setMoving] = useScreen<AlmiraItem[] | null>("move", null, (id) => { const i = byId(id); return i ? [i] : null; });
    const [making, setMaking] = useScreen("folder.new", false), [linking, setLinking] = useScreen("link.new", false);
    const [chosen, setChosen] = useState<string[]>([]);
    const { run, busy } = usePortalAction();
    const confirm = useConfirm();
    const input = useRef<HTMLInputElement>(null);
    const [over, setOver] = useState(false);
    const depth = useRef(0);
    const bin = view === "BIN" && !folder, mayAdd = folder ? list.data?.folderMine === true : view === "FILES" || view === "RECENT";
    const items = list.data?.items ?? [], picked = items.filter((i) => chosen.includes(i.id));
    const refresh = () => { list.mutate(); onChanged(); };
    const { uploads, send, clear, sending } = useAlmiraUpload(refresh);
    const reload = list.mutate;
    useEffect(() => { if (version) reload(); }, [version, reload]);
    useEffect(() => { if (!sending) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stay); return () => window.removeEventListener("beforeunload", stay); }, [sending]);

    const ids = (all: AlmiraItem[]) => ({ ids: all.map((i) => i.id) });
    const done = () => { setChosen([]); refresh(); };
    const toBin = async (all: AlmiraItem[]) => {
        const shared = all.some((i) => i.shares > 0), what = all.length === 1 ? `"${all[0].name}"` : `${all.length} items`;
        if (!(await confirm({ title: "Put in the bin", message: `Put ${what} in the bin?${shared ? " People it is shared with can no longer open it." : ""} You can restore it for 30 days.`, confirmLabel: "Put in the bin" }))) return;
        closePreview();
        if (await run("POST", "/almira/bin", ids(all), "In the bin.")) done();
    };
    const restore = async (all: AlmiraItem[]) => { if (await run("POST", "/almira/restore", ids(all), "Restored.")) done(); };
    const erase = async (all: AlmiraItem[] | null) => { if (await confirm({ title: "Delete for good", message: `${!all ? "Everything in the bin" : all.length === 1 ? `"${all[0].name}"` : `${all.length} items`} will be deleted and cannot be brought back.`, confirmLabel: "Delete for good" }) && (await run("POST", "/almira/delete", all ? ids(all) : { all: true }, "Deleted for good."))) done(); };
    const star = async (i: AlmiraItem) => { if (await run("PATCH", `/almira/${i.id}`, { starred: !i.starred })) list.mutate(); };
    const shelves = async () => { const res = await run("POST", "/almira/shelves", {}, "Your folders are ready."); if (res) refresh(); };
    const open = (i: AlmiraItem) => (i.kind === "FOLDER" ? go({ folder: i.id }) : onOpen(i.id));

    const dragging = (e: React.DragEvent) => mayAdd && e.dataTransfer.types.includes("Files");
    const addButtons = <><Button leftSection={<Upload1 size={16} />} onClick={() => input.current?.click()}>Add files</Button><Button variant="outline" leftSection={<FolderPlus size={16} />} onClick={() => setMaking(true)}>New folder</Button><Button variant="outline" leftSection={<Globe2 size={16} />} onClick={() => setLinking(true)}>Save a link</Button></>;
    const empty = EMPTY[view];
    return (
        <div className="relative" onDragEnter={(e) => { if (dragging(e)) { e.preventDefault(); depth.current++; setOver(true); } }} onDragOver={(e) => { if (dragging(e)) e.preventDefault(); }}
            onDragLeave={() => { if (over && --depth.current <= 0) { depth.current = 0; setOver(false); } }} onDrop={(e) => { if (!dragging(e)) return; e.preventDefault(); depth.current = 0; setOver(false); send([...e.dataTransfer.files], folder); }}>
            <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" aria-label="Files to add" onChange={(e) => { if (e.target.files?.length) send([...e.target.files], folder); e.target.value = ""; }} />
            {folder && (
                <nav aria-label="Folder" className="mb-4 flex flex-wrap items-center gap-1 text-sm">
                    <button type="button" onClick={() => go(list.data && !list.data.folderMine ? { view: "SHARED" } : {})} className="rounded-lg px-2 py-1.5 font-semibold text-[#11224E] hover:bg-slate-200 dark:text-white dark:hover:bg-white/10">{list.data && !list.data.folderMine ? "Shared with me" : "My files"}</button>
                    {list.data?.trail.map((t, i, all) => <span key={t.id} className="flex min-w-0 items-center gap-1"><ChevronRight size={14} className="shrink-0 text-slate-400" /><button type="button" aria-current={i === all.length - 1 ? "page" : undefined} onClick={() => go({ folder: t.id })} className="break-words rounded-lg px-2 py-1.5 text-left hover:bg-slate-200 aria-[current=page]:font-semibold dark:hover:bg-white/10">{t.name}</button></span>)}
                </nav>
            )}
            {mayAdd && <div className="mb-4 flex flex-wrap items-center gap-2">{addButtons}<span className="hidden text-sm text-slate-500 lg:inline dark:text-slate-400">or drop files anywhere here, up to 50 MB each</span></div>}
            {uploads.length > 0 && (
                <section aria-label="Files being added" className="raise mb-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="mb-2 flex items-center justify-between gap-3"><h2 role="status" className="text-sm font-bold">{sending ? `Adding ${uploads.filter((u) => u.state !== "DONE" && u.state !== "FAILED").length} of ${uploads.length}` : uploads.some((u) => u.state === "FAILED") ? "Some files were not added" : "All files added"}</h2>{!sending && <Button size="xs" variant="subtle" onClick={clear}>Close</Button>}</div>
                    <ul className="thin-scrollbar max-h-52 space-y-2 overflow-y-auto">
                        {uploads.map((u) => (
                            <li key={u.key} className="text-sm">
                                <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate">{u.name}</span>{u.state === "FAILED" ? u.retry && <Button size="xs" variant="outline" onClick={u.retry}>Try again</Button> : <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{u.state === "DONE" ? "Added" : u.state === "WAITING" ? "Waiting" : `${u.percent}%`}</span>}</div>
                                {u.state === "FAILED" ? <p className="text-xs text-red-600 dark:text-red-400">{u.error}</p> : <span className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"><span className="block h-full rounded-full bg-[#F87B1B]" style={{ width: `${u.percent}%` }} /></span>}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            <ListCard list={list} placeholder={folder ? "Search in this folder" : bin ? "Search the bin" : "Search all files"} filtered={!!type}
                filters={<><Select className="w-44" placeholder="Any type" clearable data={TYPES} value={type} onChange={setType} />{bin && items.length > 0 && <Button className="sm:ml-auto" variant="outline" color="red" onClick={() => erase(null)}>Empty the bin</Button>}</>}
                empty={folder ? <EmptyState icon={<BoxArchive1 />} title="This folder is empty" description={mayAdd ? "Add files, or drop them here." : "Nothing has been put in it yet."} action={mayAdd ? <Button onClick={() => input.current?.click()}>Add files</Button> : undefined} />
                    : view === "FILES" ? <EmptyState icon={<BoxArchive1 />} pose="wave" title="Your Almira is empty" description="Keep papers, notes, certificates and agreements here. Start with the usual folders, or add your first file." action={<div className="flex flex-wrap justify-center gap-2"><Button loading={busy} onClick={shelves}>Make the usual folders</Button><Button variant="outline" onClick={() => input.current?.click()}>Add files</Button></div>} />
                    : <EmptyState icon={<BoxArchive1 />} pose="sleep" title={empty?.title ?? "Nothing here"} description={empty?.description} />}>
                {picked.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 bg-[#11224E] px-4 py-2.5 text-white sm:px-5">
                        <span role="status" className="mr-auto text-sm font-semibold">{picked.length} chosen</span>
                        {(bin ? [["Restore", () => restore(picked)], ["Delete for good", () => erase(picked)]] as const : [["Move", () => setMoving(picked)], ["Put in the bin", () => toBin(picked)]] as const).map(([label, act]) => <button key={label} type="button" onClick={act} className="min-h-9 rounded-lg border border-white/40 px-3 text-sm font-semibold hover:bg-white/10">{label}</button>)}
                        <button type="button" onClick={() => setChosen([])} className="min-h-9 px-2 text-sm font-medium text-white/80 hover:text-white">Clear</button>
                    </div>
                )}
                <ul className={LIST}>
                    {items.map((i) => (
                        <li key={i.id} className={`${ROW} flex-nowrap`}>
                            {i.mine && <input type="checkbox" aria-label={`Choose ${i.name}`} className="size-4 shrink-0 accent-[#11224E] dark:accent-[#F87B1B]" checked={chosen.includes(i.id)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, i.id] : c.filter((x) => x !== i.id)))} />}
                            <button type="button" disabled={bin} onClick={() => open(i)} className="group flex min-w-0 flex-1 items-center gap-3 text-left">
                                <Tile item={i} />
                                <span className="min-w-0">
                                    <span className="block break-words text-sm font-semibold text-[#11224E] group-enabled:group-hover:underline dark:text-white">{i.name}</span>
                                    <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                                        <span>{[i.kind === "FOLDER" ? (i.inside === 1 ? "1 item" : `${i.inside} items`) : i.kind === "LINK" ? "Link" : fileSize(i.size), i.trashedAt ? `deleted ${fmtDate(i.trashedAt)}` : fmtDate(i.createdAt), !i.mine && `from ${i.ownerName}`].filter(Boolean).join(", ")}</span>
                                        {i.shares > 0 && !bin && <Chip tone="info">Shared</Chip>}{i.expiresOn && !bin && <Expiry on={i.expiresOn} />}
                                    </span>
                                </span>
                            </button>
                            <span className="flex shrink-0 items-center">
                                {bin ? <Button size="xs" variant="outline" aria-label={`Restore ${i.name}`} onClick={() => restore([i])}>Restore</Button> : i.mine && <>
                                    <Button size="xs" variant="subtle" aria-pressed={i.starred} aria-label={`Star ${i.name}`} onClick={() => star(i)}>{i.starred ? <StarIcon size={16} className="text-[#F87B1B]" /> : <StarFat size={16} />}</Button>
                                    <Button size="xs" variant="subtle" aria-label={`Share ${i.name}`} onClick={() => setSharing(i)}><ShareNodes size={16} /></Button>
                                    <span className="hidden sm:flex"><Button size="xs" variant="subtle" aria-label={`Rename ${i.name}`} onClick={() => setEditing(i)}><Pencil1 size={15} /></Button><Button size="xs" variant="subtle" aria-label={`Put ${i.name} in the bin`} onClick={() => toBin([i])}><Trash1 size={15} /></Button></span>
                                </>}
                            </span>
                        </li>
                    ))}
                </ul>
            </ListCard>
            {over && <div className="pointer-events-none absolute inset-0 z-20 flex min-h-48 items-center justify-center rounded-2xl border-2 border-dashed border-[#F87B1B] bg-white text-base font-bold text-[#11224E] dark:bg-slate-900 dark:text-white">Drop to add to {folder ? list.data?.trail.at(-1)?.name ?? "this folder" : "your Almira"}</div>}

            {previewing && <PreviewScreen id={previewing} onClose={closePreview} actions={{ share: setSharing, edit: setEditing, move: (i) => setMoving([i]), bin: (i) => toBin([i]) }} />}
            {sharing && <ShareScreen item={sharing} onClose={() => setSharing(null)} onSaved={refresh} />}
            {editing && <EditScreen item={editing} onClose={() => setEditing(null)} onSaved={refresh} />}
            {moving && <MoveScreen items={moving} onClose={() => setMoving(null)} onMoved={() => { closePreview(); done(); }} />}
            {making && <RecordForm title="New folder" saveLabel="Make folder" fields={[{ name: "name", label: "Folder name", required: true, maxLength: 160 }]} onClose={() => setMaking(false)} onSave={async (v) => { const res = await run("POST", "/almira/folders", { name: v.name, parentId: folder }, "Folder made."); if (res) refresh(); return !!res; }} />}
            {linking && <RecordForm title="Save a link" saveLabel="Save link" fields={[{ name: "url", label: "Web address", required: true, maxLength: 2000, placeholder: "https://" }, { name: "name", label: "Name (optional)", maxLength: 160 }, { name: "note", label: "Note (optional)", type: "textarea", maxLength: 1000 }]} onClose={() => setLinking(false)} onSave={async (v) => { const res = await run("POST", "/almira/links", { ...v, parentId: folder }, "Link saved."); if (res) refresh(); return !!res; }} />}
        </div>
    );
}
