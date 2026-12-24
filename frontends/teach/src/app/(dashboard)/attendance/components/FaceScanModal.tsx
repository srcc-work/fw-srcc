"use client";
import { useEffect, useRef, useState } from "react";
import { CameraView } from "@/components/CameraView";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { apiFetch } from "@/lib/portal";
import { loadFaceReader, readFaces } from "@/lib/face";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import type { RollStatus } from "./RollMatrix";

/** Marks students the camera recognises. The teacher checks the list before saving. */
export function FaceScanModal({ classId, students, enrolled, onMark, onClose }: { classId: string; students: { id: string; fullName: string }[]; enrolled: string[]; onMark: (id: string, status: RollStatus) => void; onClose: () => void }) {
    const token = useTeacher().session?.access_token || "";
    const [video, setVideo] = useState<HTMLVideoElement | null>(null);
    const [note, setNote] = useState("Getting the face reader ready...");
    const [found, setFound] = useState<string[]>([]);
    const seen = useRef(new Map<string, number>());

    useEffect(() => {
        if (!video || !token) return;
        let stop = false;
        (async () => {
            try { await loadFaceReader(); } catch { return setNote("The face reader could not start on this device. Scan ID cards instead."); }
            while (!stop) {
                try {
                    const faces = await readFaces(video);
                    if (stop) return;
                    if (faces.length === 0) setNote("Point the camera at the students' faces.");
                    else {
                        const res = await apiFetch(`/classes/${classId}/face-match`, token, { method: "POST", body: JSON.stringify({ descriptors: faces.map((f) => f.descriptor) }) });
                        if (stop) return;
                        const ids: string[] = res.matches.filter(Boolean);
                        setNote(`${faces.length} ${faces.length === 1 ? "face" : "faces"} in view, ${ids.length} recognised.`);
                        for (const id of ids) {
                            const times = (seen.current.get(id) ?? 0) + 1;
                            seen.current.set(id, times);
                            // Two separate frames must agree before anyone is marked.
                            if (times === 2) { onMark(id, "PRESENT"); setFound((f) => [id, ...f]); }
                        }
                    }
                } catch (err: any) { if (!stop) setNote(err.message || "Something went wrong. Trying again."); }
                await new Promise((r) => setTimeout(r, 900));
            }
        })();
        return () => { stop = true; };
    }, [video, token, classId, onMark]);

    const name = (id: string) => students.find((s) => s.id === id)?.fullName ?? "";
    const without = students.length - students.filter((s) => enrolled.includes(s.id)).length;
    return (
        <Modal opened onClose={onClose} title="Face scan" size="md">
            <div className="flex flex-col gap-4">
                {enrolled.length === 0 ? <p className="text-sm">No student in this class has face attendance set up. The office can add students after a parent gives written consent.</p> : (
                    <>
                        <CameraView onReady={setVideo} />
                        <p role="status" className="text-sm font-semibold">{note}</p>
                        <p className="text-xs text-slate-500">Pictures stay on this device and are not saved.{without > 0 ? ` ${without} students are not set up for face scan, so mark them yourself.` : ""}</p>
                        {found.length > 0 && <div><p className="text-xs text-slate-500">{found.length} marked present. Check that these are right.</p><ul className="mt-1 divide-y divide-slate-100 text-sm dark:divide-slate-800">{found.map((id) => <li key={id} className="py-1.5">{name(id)}</li>)}</ul></div>}
                    </>
                )}
                <div className="flex justify-end"><Button onClick={onClose}>Review attendance</Button></div>
            </div>
        </Modal>
    );
}
