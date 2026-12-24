"use client";
// Identical in teach and admin: change both.
import { useEffect, useState } from "react";
import { Download1, ExpandArrowTopRightSquare1, Folder1, Pencil1, ShareNodes, Trash1 } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Checkbox } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { RecordForm } from "@/components/ui/RecordForm";
import { usePortalAction, usePortalData } from "@/hooks/usePortalApi";
import { PORTAL } from "@/hooks/usePortalToken";
import { fmtDate } from "@/lib/format";
import { daysLeft, fileSize, PickList, Tile, type AlmiraItem, type AlmiraOptions } from "./shared";

const Loading = () => <div role="status" className="flex justify-center py-16"><span className="size-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#F87B1B] dark:border-slate-700 dark:border-t-[#F87B1B]" /><span className="sr-only">Loading</span></div>;
export const Expiry = ({ on }: { on: string }) => { const d = daysLeft(on); return <Chip tone={d < 0 ? "danger" : d <= 30 ? "warning" : "neutral"}>{d < 0 ? `Ran out ${fmtDate(on)}` : d === 0 ? "Runs out today" : `Valid until ${fmtDate(on)}`}</Chip>; };

/** Shows the file itself where a browser can, with everything you can do to it beside it. */
export function PreviewScreen({ id, onClose, actions }: { id: string; onClose: () => void; actions?: Record<"share" | "edit" | "move" | "bin", (i: AlmiraItem) => void> }) {
    const { data, error } = usePortalData<{ item: AlmiraItem; viewUrl: string | null; downloadUrl: string | null }>(`/almira/${id}/open`);
    // Each refresh brings a new address for the same file. Keeping the first stops the preview from reloading.
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => { if (data?.viewUrl) setUrl((u) => u ?? data.viewUrl); }, [data]);
    const item = data?.item, mime = item?.mime ?? "";
    const frame = "w-full rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800";
    return (
        <Modal opened onClose={onClose} title={item?.name ?? "File"} description={item ? [item.kind === "LINK" ? "Link" : fileSize(item.size), `added ${fmtDate(item.createdAt)}`, !item.mine && `by ${item.ownerName}`].filter(Boolean).join(", ") : undefined} size="xl">
            {error ? <EmptyState pose="lost" title="This could not be opened" description={error.message} /> : !item ? <Loading /> : (
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_260px]">
                    <div className="min-w-0">
                        {item.kind === "LINK" ? <EmptyState pose="point" title="A saved web page" description={item.url ?? ""} action={<a href={item.url!} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#11224E] px-4 text-sm font-semibold text-white dark:bg-[#F87B1B]">Open the page <ExpandArrowTopRightSquare1 size={15} /></a>} />
                            : !url ? <Loading />
                            : mime === "application/pdf" ? <iframe src={url} title={item.name} className={`${frame} h-[70vh]`} />
                            // eslint-disable-next-line @next/next/no-img-element
                            : mime.startsWith("image/") && mime !== "image/heic" ? <img src={url} alt={item.name} className={`${frame} max-h-[70vh] object-contain`} />
                            : mime.startsWith("video/") ? <video src={url} controls className={`${frame} max-h-[70vh]`} />
                            : mime.startsWith("audio/") ? <audio src={url} controls className="w-full" />
                            : <EmptyState pose="read" title="No preview for this kind of file" description="Download it to open it on this computer." />}
                    </div>
                    <div className="flex flex-col gap-3">
                        {data.downloadUrl && <a href={data.downloadUrl} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#11224E] px-4 text-sm font-semibold text-white hover:bg-[#1b3270] dark:bg-[#F87B1B]"><Download1 size={16} /> Download</a>}
                        {item.mine && actions && <>
                            <Button variant="outline" leftSection={<ShareNodes size={16} />} onClick={() => actions.share(item)}>{item.shares ? "Change sharing" : "Share"}</Button>
                            <Button variant="outline" leftSection={<Pencil1 size={16} />} onClick={() => actions.edit(item)}>Name, note and date</Button>
                            <Button variant="outline" leftSection={<Folder1 size={16} />} onClick={() => actions.move(item)}>Move</Button>
                            <Button variant="outline" color="red" leftSection={<Trash1 size={16} />} onClick={() => actions.bin(item)}>Put in the bin</Button>
                        </>}
                        {item.expiresOn && <div><Expiry on={item.expiresOn} /></div>}
                        {item.note && <p className="whitespace-pre-line break-words text-sm text-slate-600 dark:text-slate-300">{item.note}</p>}
                    </div>
                </div>
            )}
        </Modal>
    );
}

export function EditScreen({ item, onClose, onSaved }: { item: AlmiraItem; onClose: () => void; onSaved: () => void }) {
    const { run } = usePortalAction();
    return (
        <RecordForm title={item.kind === "FOLDER" ? "Rename folder" : "Name, note and date"} initial={{ name: item.name, note: item.note ?? "", expiresOn: item.expiresOn ?? "" }} onClose={onClose}
            fields={[
                { name: "name", label: "Name", required: true, maxLength: 160 },
                ...(item.kind === "FOLDER" ? [] : [{ name: "expiresOn", label: "Valid until (optional)", type: "date" as const, description: "For licences, agreements and IDs. You are reminded 30 days before, 7 days before and on the day." }]),
                { name: "note", label: "Note (optional)", type: "textarea" as const, maxLength: 1000 },
            ]}
            onSave={async (v) => { const res = await run("PATCH", `/almira/${item.id}`, item.kind === "FOLDER" ? { name: v.name, note: v.note } : v, "Saved."); if (res) onSaved(); return !!res; }} />
    );
}

export function ShareScreen({ item, onClose, onSaved }: { item: AlmiraItem; onClose: () => void; onSaved: () => void }) {
    const office = PORTAL === "ADMIN";
    const { data: options } = usePortalData<AlmiraOptions>("/almira/options");
    const { data: now, error } = usePortalData<{ people: string[]; batches: string[]; teachers: boolean; office: boolean }>(`/almira/${item.id}/shares`);
    const [pick, setPick] = useState<{ people: string[]; batches: string[]; teachers: boolean; office: boolean } | null>(null);
    const { run, busy } = usePortalAction();
    useEffect(() => { if (now) setPick((p) => p ?? now); }, [now]);
    const save = async (e: React.FormEvent) => { e.preventDefault(); if (await run("PUT", `/almira/${item.id}/shares`, pick, "Sharing saved.")) { onSaved(); onClose(); } };
    const nobody = !!pick && !pick.people.length && !pick.batches.length && !pick.teachers && !pick.office;
    return (
        <Modal opened onClose={onClose} title={`Share ${item.name}`} description={item.kind === "FOLDER" ? "Everything in this folder is shared, including files you add later." : "They can open and download it. Only you can change it."} size="md">
            {error ? <EmptyState pose="lost" title="This could not be loaded" description={error.message} /> : !pick || !options ? <Loading /> : (
                <form onSubmit={save} className="flex flex-col gap-6">
                    <PickList label="Batches" items={options.batches} chosen={pick.batches} onChange={(batches) => setPick({ ...pick, batches })} empty={office ? "No batches yet." : "You have no batches yet."} />
                    <p className="-mt-4 text-xs text-slate-500 dark:text-slate-400">Students of a batch find it on their Resources page, under Shared files.</p>
                    <PickList label="Teachers and office" items={options.people.map((p) => ({ ...p, hint: p.role }))} chosen={pick.people} onChange={(people) => setPick({ ...pick, people })} empty="Nobody else has an account yet." />
                    <div className="flex flex-col gap-3">
                        <Checkbox label="All teachers, also those who join later" checked={pick.teachers} onChange={(teachers) => setPick({ ...pick, teachers })} />
                        <Checkbox label={office ? "Everyone in the office" : "The office"} checked={pick.office} onChange={(o) => setPick({ ...pick, office: o })} />
                    </div>
                    <div className="screen-actions"><Button type="button" variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>{nobody ? "Keep private" : "Save sharing"}</Button></div>
                </form>
            )}
        </Modal>
    );
}

export function MoveScreen({ items, onClose, onMoved }: { items: Pick<AlmiraItem, "id" | "name">[]; onClose: () => void; onMoved: () => void }) {
    const { data } = usePortalData<AlmiraOptions>("/almira/options");
    const [to, setTo] = useState<string | null>(null);
    const { run, busy } = usePortalAction();
    // Folders as an indented list, without the ones being moved or anything inside them.
    const rows: { id: string; name: string; depth: number }[] = [];
    const walk = (parentId: string | null, depth: number) => { for (const f of data?.folders ?? []) if (f.parentId === parentId && !items.some((i) => i.id === f.id)) { rows.push({ ...f, depth }); walk(f.id, depth + 1); } };
    walk(null, 1);
    const save = async (e: React.FormEvent) => { e.preventDefault(); if (await run("POST", "/almira/move", { ids: items.map((i) => i.id), parentId: to }, "Moved.")) { onMoved(); onClose(); } };
    return (
        <Modal opened onClose={onClose} title={items.length === 1 ? `Move ${items[0].name}` : `Move ${items.length} items`} description="Sharing stays as it is. A folder's own sharing also applies to what you put in it." size="md">
            {!data ? <Loading /> : (
                <form onSubmit={save} className="flex flex-col gap-6">
                    <fieldset className="thin-scrollbar max-h-[50vh] overflow-y-auto rounded-xl border border-slate-200 py-1 dark:border-slate-700">
                        <legend className="sr-only">Folder</legend>
                        {[{ id: "", name: "Top of the Almira", depth: 0 }, ...rows].map((f) => (
                            <label key={f.id} className="flex min-h-11 cursor-pointer items-center gap-3 px-4 text-sm hover:bg-slate-50 dark:hover:bg-white/5" style={{ paddingLeft: 16 + Math.min(f.depth, 6) * 20 }}>
                                <input type="radio" name="folder" className="size-4 accent-[#11224E] dark:accent-[#F87B1B]" checked={(to ?? "") === f.id} onChange={() => setTo(f.id || null)} /><Tile item={{ kind: "FOLDER", mime: null }} className="size-7 [&>svg]:size-3.5" /><span className="min-w-0 break-words">{f.name}</span>
                            </label>
                        ))}
                    </fieldset>
                    <div className="screen-actions"><Button type="button" variant="outline" color="gray" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Move here</Button></div>
                </form>
            )}
        </Modal>
    );
}
