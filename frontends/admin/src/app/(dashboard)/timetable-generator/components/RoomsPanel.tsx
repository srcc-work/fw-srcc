"use client";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { NumberInput, TextInput } from "@/components/ui/FormFields";
import { useAdminAction } from "@/hooks/useAdminApi";

export interface Room { id: string; name: string; capacity: number }

export function RoomsPanel({ rooms, onChanged }: { rooms: Room[]; onChanged: () => void }) {
    const { run, busy } = useAdminAction();
    const [name, setName] = useState("");
    const [capacity, setCapacity] = useState<number | "">(40);
    const add = async () => { if (await run("POST", "/admin/rooms", { name, capacity }, "Room added.")) { setName(""); onChanged(); } };
    return (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700">
            <div><h2 className="font-bold text-[#11224E]">Rooms</h2><p className="text-sm text-[var(--text-muted)]">Needed only for offline classes.</p></div>
            {rooms.length > 0 && <ul className="divide-y divide-slate-100 text-sm">{rooms.map((r) => <li key={r.id} className="flex items-center justify-between py-2"><span>{r.name}, {r.capacity} seats</span><Button size="xs" variant="subtle" color="red" disabled={!!busy} onClick={async () => { if (await run("DELETE", `/admin/rooms/${r.id}`, undefined, "Room removed.")) onChanged(); }}>Remove</Button></li>)}</ul>}
            <div className="grid grid-cols-[1fr_6rem_auto] items-end gap-2"><TextInput label="Room name" value={name} onChange={setName} /><NumberInput label="Seats" min={1} max={1000} value={capacity} onChange={setCapacity} /><Button variant="outline" loading={!!busy} disabled={!name.trim() || !capacity} onClick={add}>Add</Button></div>
        </section>
    );
}
