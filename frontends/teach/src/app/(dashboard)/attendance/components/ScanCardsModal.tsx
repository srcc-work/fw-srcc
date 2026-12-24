"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import { CameraView } from "@/components/CameraView";
import { Button } from "@/components/ui/Button";
import { SegmentedControl, TextInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import type { RollStatus } from "./RollMatrix";

interface Student { id: string; fullName: string; admissionNumber: string | null }

/** Marks students as their ID cards are scanned. Nothing is saved until "Save attendance". */
export function ScanCardsModal({ students, onMark, onClose }: { students: Student[]; onMark: (id: string, status: RollStatus) => void; onClose: () => void }) {
    const [status, setStatus] = useState("PRESENT");
    const [video, setVideo] = useState<HTMLVideoElement | null>(null);
    const [typed, setTyped] = useState("");
    const [done, setDone] = useState<string[]>([]);
    const [note, setNote] = useState("Hold a card in front of the camera.");
    const last = useRef("");
    const byNumber = useMemo(() => new Map(students.filter((s) => s.admissionNumber).map((s) => [s.admissionNumber!.toUpperCase(), s])), [students]);

    const take = useCallback((raw: string) => {
        const code = raw.trim().toUpperCase();
        if (!code) return;
        const s = byNumber.get(code);
        if (!s) return setNote(/^ADM-\d+$/.test(code) ? `${code} is not in this class.` : "That is not a student ID card.");
        onMark(s.id, status as RollStatus);
        setDone((d) => [s.fullName, ...d.filter((n) => n !== s.fullName)]);
        setNote(`${s.fullName} marked ${status === "LATE" ? "late" : "present"}.`);
    }, [byNumber, onMark, status]);

    useEffect(() => {
        if (!video) return;
        const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        const timer = setInterval(() => {
            if (!video.videoWidth) return;
            canvas.width = 640; canvas.height = Math.round((640 * video.videoHeight) / video.videoWidth);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? "";
            // A card held still is read many times: act once, until another card or none is seen.
            if (code && code !== last.current) take(code);
            last.current = code;
        }, 200);
        return () => clearInterval(timer);
    }, [video, take]);

    return (
        <Modal opened onClose={onClose} title="Scan ID cards" size="md">
            <div className="flex flex-col gap-4">
                <SegmentedControl fullWidth value={status} onChange={(v) => { setStatus(v); last.current = ""; }} data={[{ value: "PRESENT", label: "Mark present" }, { value: "LATE", label: "Mark late" }]} />
                <CameraView onReady={setVideo} />
                <p role="status" className="text-sm font-semibold">{note}</p>
                <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); take(typed); setTyped(""); }}>
                    <TextInput className="flex-1" label="Or type the card number" placeholder="ADM-00012" value={typed} onChange={setTyped} /><Button type="submit" variant="outline">Add</Button>
                </form>
                {done.length > 0 && <div><p className="text-xs text-slate-500">{done.length} scanned</p><ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">{done.map((n) => <li key={n} className="py-1.5">{n}</li>)}</ul></div>}
                <div className="flex justify-end"><Button onClick={onClose}>Review attendance</Button></div>
            </div>
        </Modal>
    );
}
