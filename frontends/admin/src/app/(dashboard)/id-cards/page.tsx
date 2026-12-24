"use client";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { ManagementTable } from "@/components/ManagementTable";
import { PrintSheet } from "@/components/PrintSheet";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Tabs } from "@/components/ui/FormFields";
import { useAdminData } from "@/hooks/useAdminApi";

interface Card { id: string; fullName: string; number: string | null; photoUrl: string | null; line: string | null; phone: string | null; bloodGroup: string | null; sessionName: string | null }

// Fixed physical size (CR80, the standard plastic card) so prints fit card holders.
function IdCard({ card, type }: { card: Card; type: string }) {
    return (
        <div style={{ width: "85.6mm", height: "54mm", border: "1px solid #11224E", borderRadius: "3mm", overflow: "hidden", color: "#11224E", background: "#fff", breakInside: "avoid", display: "flex", flexDirection: "column", fontSize: "2.9mm", lineHeight: 1.35 }}>
            <div style={{ background: "#11224E", color: "#fff", padding: "2mm 3mm", display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "3.4mm" }}>
                <span>SRCC</span><span>{type === "student" ? "Student" : "Teacher"}{card.sessionName ? ` ${card.sessionName}` : ""}</span>
            </div>
            <div style={{ display: "flex", gap: "3mm", padding: "3mm", flex: 1 }}>
                <div style={{ width: "22mm", height: "28mm", border: "1px solid #CBD5E1", borderRadius: "1.5mm", overflow: "hidden", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#64748B" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {card.photoUrl ? <img src={card.photoUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : "Photo"}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: "4.2mm", fontWeight: 800, lineHeight: 1.15 }}>{card.fullName}</p>
                    {card.line && <p>{card.line}</p>}
                    <p style={{ marginTop: "1.5mm", fontWeight: 700 }}>{card.number ?? "No number yet"}</p>
                    {card.bloodGroup && <p>Blood group {card.bloodGroup}</p>}
                    {card.phone && <p>{type === "student" ? "Emergency" : "Phone"} {card.phone}</p>}
                </div>
                {card.number && <div style={{ alignSelf: "flex-end" }}><QRCodeSVG value={card.number} size={60} fgColor="#11224E" /></div>}
            </div>
        </div>
    );
}

export default function IdCardsPage() {
    const [type, setType] = useState("student");
    const { data, isLoading } = useAdminData<{ cards: Card[] }>(`/admin/id-cards?type=${type}`);
    const cards = data?.cards ?? [];
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [printing, setPrinting] = useState(false);
    const chosen = cards.filter((c) => selected.has(c.id));
    return (
        <div className="mx-auto w-full max-w-[1280px] space-y-5 p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={type} onChange={(v) => { setType(v); setSelected(new Set()); }} items={[{ value: "student", label: "Students" }, { value: "teacher", label: "Teachers" }]} />
                <Button disabled={chosen.length === 0} onClick={() => setPrinting(true)}>{chosen.length ? `Print ${chosen.length} cards` : "Select people to print"}</Button>
            </div>
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_auto]">
                <ManagementTable rows={cards} isLoading={isLoading} selectable selectedIds={selected} onSelectionChange={setSelected} getId={(c) => c.id} getSearchText={(c) => `${c.fullName} ${c.number ?? ""} ${c.line ?? ""}`} searchPlaceholder="Search by name, number or batch..." emptyMessage="Nobody here yet."
                    columns={[
                        { key: "n", label: "Name", render: (c) => <div><p className="font-semibold">{c.fullName}</p><p className="text-xs text-[var(--text-muted)]">{c.line ?? "-"}</p></div> },
                        { key: "i", label: "Number", render: (c) => c.number ?? "-" },
                        { key: "m", label: "Missing", render: (c) => { const m = [!c.photoUrl && "photo", type === "student" && !c.bloodGroup && "blood group", type === "student" && !c.number && "admission form", !c.phone && "phone"].filter(Boolean); return m.length ? <span className="text-xs text-[var(--text-muted)]">{m.join(", ")}</span> : <Chip tone="success">Ready</Chip>; } },
                    ]} />
                {chosen[0] && <div className="space-y-2"><p className="text-sm font-semibold">Preview</p><IdCard card={chosen[0]} type={type} /></div>}
            </div>
            {printing && <PrintSheet onDone={() => setPrinting(false)}><div style={{ display: "flex", flexWrap: "wrap", gap: "6mm" }}>{chosen.map((c) => <IdCard key={c.id} card={c} type={type} />)}</div></PrintSheet>}
        </div>
    );
}
