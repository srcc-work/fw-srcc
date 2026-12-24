"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as fabric from "fabric";
import { FontSquare, MultipleImages, UploadCloud, Trash1, ArrowAngularTopLeft, ArrowAngularTopRight } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { TextInput, Select, NumberInput, Checkbox, SegmentedControl } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

// Mirrors services/scheduling-service/src/documentRenderService.ts's CanvasField/
// CanvasJson shape exactly - this editor serializes INTO that shape on save
// rather than storing fabric's own raw object graph, so the headless
// @napi-rs/canvas renderer never has to reconstruct a fabric object tree.
type TextFieldJson = {
    id: string;
    kind: "text";
    x: number;
    y: number;
    width: number;
    fontSize: number;
    fontFamily: string;
    color: string;
    align: "left" | "center" | "right";
    bold?: boolean;
    text: string;
};
type QrFieldJson = { id: string; kind: "qr"; x: number; y: number; size: number; text: string };
type CanvasFieldJson = TextFieldJson | QrFieldJson;
type BackgroundJson = { x: number; y: number; width: number; height: number };
export type CanvasJsonPayload = { canvasWidth: number; canvasHeight: number; background?: BackgroundJson; fields: CanvasFieldJson[] };

// Every certificate template uses the same fixed canvas size regardless of
// the uploaded background's own pixel dimensions - keeps every template
// consistent (standard landscape certificate ratio, ~A4 landscape) instead
// of inheriting whatever size the admin's source image happened to be.
const STANDARD_CANVAS_WIDTH = 1200;
const STANDARD_CANVAS_HEIGHT = 850;

// Cross-platform fonts that ship with every major OS/browser - no
// next/font loading needed, @napi-rs/canvas resolves these against the
// render server's system fonts the same way the browser does locally.
const FONT_FAMILY_OPTIONS = [
    { value: "Roboto", label: "Roboto" },
    { value: "Arial", label: "Arial" },
    { value: "Helvetica", label: "Helvetica" },
    { value: "Georgia", label: "Georgia" },
    { value: '"Times New Roman", serif', label: "Times New Roman" },
    { value: '"Courier New", monospace', label: "Courier New" },
    { value: "Verdana", label: "Verdana" },
    { value: "Tahoma", label: "Tahoma" },
    { value: '"Trebuchet MS", sans-serif', label: "Trebuchet MS" },
    { value: '"Segoe UI", sans-serif', label: "Segoe UI" },
    { value: "Garamond, serif", label: "Garamond" },
    { value: "Impact", label: "Impact" },
    { value: '"Comic Sans MS", cursive', label: "Comic Sans MS" },
];

export interface CanvasEditorProps {
    token: string;
    templateId?: string;
    initialName?: string;
    initialBackgroundImageUrl?: string;
    initialBackgroundImagePath?: string;
    initialCanvasJson?: CanvasJsonPayload;
    onSaved: (template: any) => void;
    onCancel: () => void;
}

const TOKEN_OPTIONS = [
    { value: "{{studentName}}", label: "Student name" },
    { value: "{{batchName}}", label: "Batch name" },
    { value: "{{title}}", label: "Certificate title" },
    { value: "{{issueDate}}", label: "Issue date" },
    { value: "{{verificationCode}}", label: "Verification code" },
];

const MAX_DISPLAY_WIDTH = 820;
const QR_PLACEHOLDER_NATURAL_SIZE = 160;

// Visual stand-in only - the server renders a real scannable QR from the
// bound token at issue time, this just shows the admin roughly where it'll sit.
function makeQrPlaceholderDataUrl(): string {
    const cells = 8;
    const cellSize = QR_PLACEHOLDER_NATURAL_SIZE / cells;
    let rects = "";
    for (let y = 0; y < cells; y++) {
        for (let x = 0; x < cells; x++) {
            if ((x + y) % 2 === 0) continue;
            rects += `<rect x="${x * cellSize}" y="${y * cellSize}" width="${cellSize}" height="${cellSize}" fill="#11224E"/>`;
        }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${QR_PLACEHOLDER_NATURAL_SIZE}" height="${QR_PLACEHOLDER_NATURAL_SIZE}"><rect width="100%" height="100%" fill="white"/>${rects}</svg>`;
    return `data:image/svg+xml;base64,${btoa(svg)}`;
}

const TEXT_HIDDEN_CONTROLS = { mt: false, mb: false, ml: false, tl: false, tr: false, bl: false, br: false, mtr: false, mr: true };
const QR_HIDDEN_CONTROLS = { mt: false, mb: false, ml: false, mr: false, tl: false, tr: false, bl: false, mtr: false, br: true };
const BG_HIDDEN_CONTROLS = { mtr: true };

// Default "cover" fit - scales the image up just enough that it fills the
// whole fixed canvas with no gaps, cropping the overflow, centered.
function coverFit(imgW: number, imgH: number): BackgroundJson {
    const scale = Math.max(STANDARD_CANVAS_WIDTH / imgW, STANDARD_CANVAS_HEIGHT / imgH);
    const width = imgW * scale;
    const height = imgH * scale;
    return { x: (STANDARD_CANVAS_WIDTH - width) / 2, y: (STANDARD_CANVAS_HEIGHT - height) / 2, width, height };
}

const HISTORY_LIMIT = 60;
const HISTORY_DEBOUNCE_MS = 350;

export function CanvasEditor({
    token,
    templateId,
    initialName,
    initialBackgroundImageUrl,
    initialBackgroundImagePath,
    initialCanvasJson,
    onSaved,
    onCancel,
}: CanvasEditorProps) {
    const notifications = useNotifications();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const canvasElRef = useRef<HTMLCanvasElement>(null);
    const fabricCanvasRef = useRef<fabric.Canvas | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    // Cached raw background <img> element (no custom .data prop, real
    // HTMLImageElement) so undo/redo can rebuild a fresh fabric.FabricImage
    // from it without re-fetching over the network each time.
    const bgImageElRef = useRef<HTMLImageElement | null>(null);

    const [name, setName] = useState(initialName ?? "");
    const [backgroundImagePath, setBackgroundImagePath] = useState(initialBackgroundImagePath ?? "");
    const [backgroundImageUrl, setBackgroundImageUrl] = useState(initialBackgroundImageUrl ?? "");
    const [uploadingBg, setUploadingBg] = useState(false);
    const [saving, setSaving] = useState(false);
    const [ready, setReady] = useState(false);
    const [selected, setSelected] = useState<fabric.Object | null>(null);
    const [, setVersion] = useState(0);
    const bump = () => setVersion((v) => v + 1);

    // Undo/redo history - snapshots of the whole canvas as fabric JSON.
    const historyRef = useRef<{ stack: string[]; index: number }>({ stack: [], index: -1 });
    const restoringRef = useRef(false);
    const historyDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);

    const syncHistoryButtons = () => {
        const h = historyRef.current;
        setCanUndo(h.index > 0);
        setCanRedo(h.index < h.stack.length - 1);
    };

    // Serializes the live fabric canvas into the app's own plain-object
    // payload shape (same shape saved to the backend) rather than fabric's
    // generic toJSON() - keeps undo/redo symmetric with save/load and sidesteps
    // fabric v7's canvas-level toJSON() being zero-arg (can't ask it to keep
    // custom .data), while per-object toObject() support for extra properties
    // is unnecessary complexity we don't need.
    const serializeCanvas = useCallback((canvas: fabric.Canvas): CanvasJsonPayload => {
        let background: BackgroundJson | undefined;
        const fields: CanvasFieldJson[] = canvas.getObjects().flatMap((obj: any): CanvasFieldJson[] => {
            const data = obj.data || {};
            if (data.kind === "background") {
                background = { x: obj.left, y: obj.top, width: obj.getScaledWidth(), height: obj.getScaledHeight() };
                return [];
            }
            if (data.kind === "text") {
                const width = obj.width;
                let x = obj.left;
                if (obj.textAlign === "center") x = obj.left + width / 2;
                else if (obj.textAlign === "right") x = obj.left + width;
                return [{
                    id: data.id,
                    kind: "text",
                    x,
                    y: obj.top,
                    width,
                    fontSize: obj.fontSize,
                    fontFamily: obj.fontFamily,
                    color: obj.fill,
                    align: obj.textAlign,
                    bold: obj.fontWeight === "bold",
                    text: obj.text,
                }];
            }
            return [{
                id: data.id,
                kind: "qr",
                x: obj.left,
                y: obj.top,
                size: obj.getScaledWidth(),
                text: data.qrText || "{{verificationUrl}}",
            }];
        });
        return { canvasWidth: STANDARD_CANVAS_WIDTH, canvasHeight: STANDARD_CANVAS_HEIGHT, background, fields };
    }, []);

    // Rebuilds the canvas's object graph from a payload snapshot - mirrors the
    // initial-mount field-restoration loop below, reused for undo/redo so both
    // paths construct fabric objects the exact same way. Background is rebuilt
    // from the cached <img> element (bgImageElRef), no network refetch.
    const populateCanvasFromPayload = useCallback((canvas: fabric.Canvas, payload: CanvasJsonPayload, onDone: () => void) => {
        canvas.clear();
        const bgEl = bgImageElRef.current;
        if (bgEl) {
            const img = new fabric.FabricImage(bgEl);
            const naturalW = bgEl.naturalWidth || STANDARD_CANVAS_WIDTH;
            const naturalH = bgEl.naturalHeight || STANDARD_CANVAS_HEIGHT;
            const bg = payload.background ?? coverFit(naturalW, naturalH);
            img.set({ originX: "left", originY: "top", left: bg.x, top: bg.y, scaleX: bg.width / naturalW, scaleY: bg.height / naturalH, selectable: true, evented: true });
            (img as any).data = { kind: "background" };
            img.setControlsVisibility(BG_HIDDEN_CONTROLS);
            canvas.add(img);
            canvas.sendObjectToBack(img);
        }

        let pendingQr = payload.fields.filter((f) => f.kind === "qr").length;
        const maybeDone = () => {
            if (pendingQr > 0) return;
            canvas.requestRenderAll();
            onDone();
        };

        for (const f of payload.fields) {
            if (f.kind === "text") {
                let left = f.x;
                if (f.align === "center") left = f.x - f.width / 2;
                else if (f.align === "right") left = f.x - f.width;
                const box = new fabric.Textbox(f.text, {
                    left,
                    top: f.y,
                    width: f.width,
                    fontSize: f.fontSize,
                    fontFamily: f.fontFamily,
                    fill: f.color,
                    textAlign: f.align,
                    fontWeight: f.bold ? "bold" : "normal",
                });
                (box as any).data = { id: f.id, kind: "text" };
                box.setControlsVisibility(TEXT_HIDDEN_CONTROLS);
                canvas.add(box);
            } else {
                fabric.FabricImage.fromURL(makeQrPlaceholderDataUrl()).then((qrImg) => {
                    const natural = qrImg.width || QR_PLACEHOLDER_NATURAL_SIZE;
                    const scale = f.size / natural;
                    qrImg.set({ originX: "left", originY: "top", left: f.x, top: f.y, scaleX: scale, scaleY: scale });
                    (qrImg as any).data = { id: f.id, kind: "qr", qrText: f.text };
                    qrImg.setControlsVisibility(QR_HIDDEN_CONTROLS);
                    qrImg.on("scaling", () => qrImg.set("scaleY", qrImg.scaleX));
                    canvas.add(qrImg);
                    pendingQr -= 1;
                    maybeDone();
                });
            }
        }
        maybeDone();
    }, []);

    const pushHistory = useCallback(() => {
        const canvas = fabricCanvasRef.current;
        if (!canvas || restoringRef.current) return;
        const json = JSON.stringify(serializeCanvas(canvas));
        const h = historyRef.current;
        if (h.stack[h.index] === json) return;
        h.stack = h.stack.slice(0, h.index + 1);
        h.stack.push(json);
        if (h.stack.length > HISTORY_LIMIT) h.stack.shift();
        h.index = h.stack.length - 1;
        syncHistoryButtons();
    }, [serializeCanvas]);

    const scheduleHistoryPush = useCallback(() => {
        if (historyDebounceRef.current) clearTimeout(historyDebounceRef.current);
        historyDebounceRef.current = setTimeout(pushHistory, HISTORY_DEBOUNCE_MS);
    }, [pushHistory]);

    const commit = () => {
        bump();
        scheduleHistoryPush();
    };

    const restoreSnapshot = useCallback((json: string) => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        restoringRef.current = true;
        const payload: CanvasJsonPayload = JSON.parse(json);
        populateCanvasFromPayload(canvas, payload, () => {
            setSelected(null);
            restoringRef.current = false;
            bump();
            syncHistoryButtons();
        });
    }, [populateCanvasFromPayload]);

    const undo = useCallback(() => {
        if (historyDebounceRef.current) { clearTimeout(historyDebounceRef.current); historyDebounceRef.current = null; pushHistory(); }
        const h = historyRef.current;
        if (h.index <= 0) return;
        h.index -= 1;
        restoreSnapshot(h.stack[h.index]);
    }, [pushHistory, restoreSnapshot]);

    const redo = useCallback(() => {
        const h = historyRef.current;
        if (h.index >= h.stack.length - 1) return;
        h.index += 1;
        restoreSnapshot(h.stack[h.index]);
    }, [restoreSnapshot]);

    // Ctrl/Cmd+Z to undo, Ctrl/Cmd+Y or Ctrl/Cmd+Shift+Z to redo - skipped
    // while focus is in a text input (including fabric's own hidden
    // edit-textarea for in-canvas text editing) so native text undo isn't hijacked.
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const tag = (document.activeElement?.tagName || "").toUpperCase();
            if (tag === "INPUT" || tag === "TEXTAREA") return;
            if (!(e.ctrlKey || e.metaKey)) return;
            const key = e.key.toLowerCase();
            if (key === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
            else if (key === "y" || (key === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [undo, redo]);

    // Mounts the fabric canvas once a background image URL exists. Canvas
    // coordinate space is always the fixed standard certificate size
    // (STANDARD_CANVAS_WIDTH/HEIGHT), not the uploaded image's own pixel
    // size - the background is a normal, resizable/movable canvas object
    // (not canvas.backgroundImage) so the admin can drag/resize it like any
    // other field, defaulting to a centered "cover" fit that fills the canvas.
    useEffect(() => {
        if (!backgroundImageUrl || !canvasElRef.current) return;
        let disposed = false;
        const canvas = new fabric.Canvas(canvasElRef.current, { preserveObjectStacking: true });
        fabricCanvasRef.current = canvas;

        const zoom = Math.min(1, MAX_DISPLAY_WIDTH / STANDARD_CANVAS_WIDTH);
        canvas.setDimensions({ width: STANDARD_CANVAS_WIDTH * zoom, height: STANDARD_CANVAS_HEIGHT * zoom });
        canvas.setZoom(zoom);

        canvas.on("selection:created", (e: any) => setSelected(e.selected?.[0] ?? null));
        canvas.on("selection:updated", (e: any) => setSelected(e.selected?.[0] ?? null));
        canvas.on("selection:cleared", () => setSelected(null));
        canvas.on("object:modified", () => { bump(); scheduleHistoryPush(); });
        canvas.on("object:scaling", bump);
        canvas.on("object:added", () => { if (!restoringRef.current) scheduleHistoryPush(); });
        canvas.on("object:removed", () => { if (!restoringRef.current) scheduleHistoryPush(); });

        fabric.FabricImage.fromURL(backgroundImageUrl, { crossOrigin: "anonymous" }).then((img) => {
            if (disposed) return;
            // Read natural size off the raw <img> element (.naturalWidth/Height),
            // not fabric's own img.width/height - those can transiently read 0
            // right after a crossOrigin-triggered reload, silently falling back
            // to the canvas's own 1200x850 as the "natural size" and rendering
            // the image unscaled/mispositioned (caught via real QA screenshot).
            const el = img.getElement() as HTMLImageElement;
            const naturalW = el.naturalWidth || img.width || STANDARD_CANVAS_WIDTH;
            const naturalH = el.naturalHeight || img.height || STANDARD_CANVAS_HEIGHT;
            const bg = initialCanvasJson?.background ?? coverFit(naturalW, naturalH);
            img.set({
                originX: "left",
                originY: "top",
                left: bg.x,
                top: bg.y,
                scaleX: bg.width / naturalW,
                scaleY: bg.height / naturalH,
                selectable: true,
                evented: true,
            });
            (img as any).data = { kind: "background" };
            img.setControlsVisibility(BG_HIDDEN_CONTROLS);
            canvas.add(img);
            canvas.sendObjectToBack(img);
            canvas.requestRenderAll();
            setReady(true);
            bgImageElRef.current = el;

            if (initialCanvasJson) {
                for (const f of initialCanvasJson.fields) {
                    if (f.kind === "text") {
                        let left = f.x;
                        if (f.align === "center") left = f.x - f.width / 2;
                        else if (f.align === "right") left = f.x - f.width;
                        const box = new fabric.Textbox(f.text, {
                            left,
                            top: f.y,
                            width: f.width,
                            fontSize: f.fontSize,
                            fontFamily: f.fontFamily,
                            fill: f.color,
                            textAlign: f.align,
                            fontWeight: f.bold ? "bold" : "normal",
                        });
                        (box as any).data = { id: f.id, kind: "text" };
                        box.setControlsVisibility(TEXT_HIDDEN_CONTROLS);
                        canvas.add(box);
                    } else {
                        fabric.FabricImage.fromURL(makeQrPlaceholderDataUrl()).then((qrImg) => {
                            if (disposed) return;
                            const natural = qrImg.width || QR_PLACEHOLDER_NATURAL_SIZE;
                            const scale = f.size / natural;
                            qrImg.set({ originX: "left", originY: "top", left: f.x, top: f.y, scaleX: scale, scaleY: scale });
                            (qrImg as any).data = { id: f.id, kind: "qr", qrText: f.text };
                            qrImg.setControlsVisibility(QR_HIDDEN_CONTROLS);
                            qrImg.on("scaling", () => qrImg.set("scaleY", qrImg.scaleX));
                            canvas.add(qrImg);
                            canvas.requestRenderAll();
                        });
                    }
                }
                canvas.requestRenderAll();
            }

            // Seed undo history with the just-loaded baseline state.
            historyRef.current = { stack: [], index: -1 };
            setTimeout(() => { pushHistory(); syncHistoryButtons(); }, 0);
        });

        return () => {
            disposed = true;
            canvas.dispose();
            fabricCanvasRef.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [backgroundImageUrl]);

    // New fields default to distinct, non-overlapping positions derived from
    // the actual (possibly small) background image size - a fixed top-left
    // pixel offset for every field made the QR placeholder fully obscure a
    // freshly-added text field on anything smaller than a large poster-sized
    // background (caught via real QA screenshot, not a guess).
    const addText = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas || !ready) return;
        const id = `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const width = Math.min(300, STANDARD_CANVAS_WIDTH * 0.7);
        const box = new fabric.Textbox("{{studentName}}", {
            left: (STANDARD_CANVAS_WIDTH - width) / 2,
            top: STANDARD_CANVAS_HEIGHT * 0.4,
            width,
            fontSize: Math.max(14, Math.round(STANDARD_CANVAS_WIDTH * 0.05)),
            fontFamily: "Roboto",
            fill: "#11224E",
            textAlign: "center",
            fontWeight: "normal",
        });
        (box as any).data = { id, kind: "text" };
        box.setControlsVisibility(TEXT_HIDDEN_CONTROLS);
        canvas.add(box);
        canvas.setActiveObject(box);
        canvas.requestRenderAll();
        setSelected(box);
        commit();
    };

    const addQr = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas || !ready) return;
        const id = `f_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const size = Math.min(QR_PLACEHOLDER_NATURAL_SIZE, STANDARD_CANVAS_WIDTH * 0.2, STANDARD_CANVAS_HEIGHT * 0.35);
        const scale = size / QR_PLACEHOLDER_NATURAL_SIZE;
        fabric.FabricImage.fromURL(makeQrPlaceholderDataUrl()).then((img) => {
            img.set({ originX: "left", originY: "top", left: STANDARD_CANVAS_WIDTH - size - STANDARD_CANVAS_WIDTH * 0.05, top: STANDARD_CANVAS_HEIGHT - size - STANDARD_CANVAS_HEIGHT * 0.08, scaleX: scale, scaleY: scale });
            (img as any).data = { id, kind: "qr", qrText: "{{verificationUrl}}" };
            img.setControlsVisibility(QR_HIDDEN_CONTROLS);
            img.on("scaling", () => img.set("scaleY", img.scaleX));
            canvas.add(img);
            canvas.setActiveObject(img);
            canvas.requestRenderAll();
            setSelected(img);
            commit();
        });
    };

    // Resets the background field to a centered "fill the canvas" cover fit.
    const resetBackgroundFill = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas) return;
        // Look up the live background object on the canvas directly rather than
        // trusting the `selected` React state (avoids acting on a stale
        // reference), and use the cached <img>'s naturalWidth/Height (see mount
        // effect comment) rather than fabric's own possibly-stale img.width.
        const img = canvas.getObjects().find((o: any) => o.data?.kind === "background") as fabric.FabricImage | undefined;
        if (!img) return;
        const el = bgImageElRef.current;
        const naturalW = el?.naturalWidth || img.width || STANDARD_CANVAS_WIDTH;
        const naturalH = el?.naturalHeight || img.height || STANDARD_CANVAS_HEIGHT;
        const bg = coverFit(naturalW, naturalH);
        img.set({ left: bg.x, top: bg.y, scaleX: bg.width / naturalW, scaleY: bg.height / naturalH });
        canvas.requestRenderAll();
        commit();
    };

    const deleteSelected = () => {
        const canvas = fabricCanvasRef.current;
        if (!canvas || !selected) return;
        if ((selected as any).data?.kind === "background") return;
        canvas.remove(selected);
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        setSelected(null);
        commit();
    };

    const handleBackgroundFile = async (file: File) => {
        setUploadingBg(true);
        try {
            const res = await apiFetch("/admin/document-templates/upload-url", token, {
                method: "POST",
                body: JSON.stringify({ fileName: file.name }),
            });
            if (!res.success) throw new Error(res.error || "Failed to get upload URL");
            const putRes = await fetch(res.signedUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
            if (!putRes.ok) throw new Error("Upload failed");
            setBackgroundImagePath(res.path);
            setBackgroundImageUrl(URL.createObjectURL(file));
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Background upload failed." });
        } finally {
            setUploadingBg(false);
        }
    };

    const buildCanvasJson = useCallback((): CanvasJsonPayload | null => {
        const canvas = fabricCanvasRef.current;
        if (!canvas || !ready) return null;
        return serializeCanvas(canvas);
    }, [ready, serializeCanvas]);

    const handleSave = async () => {
        if (!name.trim()) {
            notifications.show({ color: "red", message: "Give the template a name first." });
            return;
        }
        if (!backgroundImagePath) {
            notifications.show({ color: "red", message: "Upload a background image first." });
            return;
        }
        const canvasJson = buildCanvasJson();
        if (!canvasJson) {
            notifications.show({ color: "red", message: "Canvas isn't ready yet." });
            return;
        }
        setSaving(true);
        try {
            const body = JSON.stringify({ type: "CERTIFICATE", name: name.trim(), backgroundImagePath, canvasJson });
            const res = templateId
                ? await apiFetch(`/admin/document-templates/${templateId}`, token, { method: "PATCH", body })
                : await apiFetch("/admin/document-templates", token, { method: "POST", body });
            if (!res.success) throw new Error(res.error || "Failed to save template");
            notifications.show({ color: "teal", message: "Template saved." });
            onSaved(res.template);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to save template." });
        } finally {
            setSaving(false);
        }
    };

    const selData: any = (selected as any)?.data;
    const isText = selData?.kind === "text";
    const isQr = selData?.kind === "qr";
    const isBackground = selData?.kind === "background";
    const displayW = Math.round(STANDARD_CANVAS_WIDTH * Math.min(1, MAX_DISPLAY_WIDTH / STANDARD_CANVAS_WIDTH));
    const displayH = Math.round(STANDARD_CANVAS_HEIGHT * Math.min(1, MAX_DISPLAY_WIDTH / STANDARD_CANVAS_WIDTH));

    return (
        <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3 flex-wrap">
                <TextInput placeholder="Template name (e.g. Course Completion Certificate)" value={name} onChange={setName} className="w-72" />
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleBackgroundFile(file);
                        e.target.value = "";
                    }}
                />
                <Button variant="outline" color="gray" leftSection={<UploadCloud size={16} />} loading={uploadingBg} onClick={() => fileInputRef.current?.click()}>
                    {backgroundImageUrl ? "Replace background" : "Upload background"}
                </Button>
                <Button variant="outline" color="gray" leftSection={<FontSquare size={16} />} disabled={!ready} onClick={addText}>
                    Add text
                </Button>
                <Button variant="outline" color="gray" leftSection={<MultipleImages size={16} />} disabled={!ready} onClick={addQr}>
                    Add QR code
                </Button>
                <span title="Undo (Ctrl+Z)">
                    <Button variant="outline" color="gray" leftSection={<ArrowAngularTopLeft size={16} />} disabled={!canUndo} onClick={undo}>
                        Undo
                    </Button>
                </span>
                <span title="Redo (Ctrl+Y)">
                    <Button variant="outline" color="gray" leftSection={<ArrowAngularTopRight size={16} />} disabled={!canRedo} onClick={redo}>
                        Redo
                    </Button>
                </span>
                {selected && !isBackground && (
                    <Button variant="outline" color="red" leftSection={<Trash1 size={16} />} onClick={deleteSelected}>
                        Delete field
                    </Button>
                )}
                <div className="ml-auto flex items-center gap-2">
                    <Button variant="outline" color="gray" onClick={onCancel}>Cancel</Button>
                    <Button loading={saving} onClick={handleSave}>Save template</Button>
                </div>
            </div>

            <div className="flex flex-col items-start gap-5 lg:flex-row">
                <div
                    className="max-w-full shrink-0 overflow-x-auto rounded-xl"
                    style={{ border: `1px solid ${c.border}`, backgroundColor: "#F1F5F9" }}
                >
                    {!backgroundImageUrl ? (
                        <div className="flex items-center justify-center text-sm" style={{ color: c.textMuted, width: displayW, height: displayH }}>
                            Upload a background image to start placing fields.
                        </div>
                    ) : (
                        <canvas ref={canvasElRef} />
                    )}
                </div>

                <div className="flex-1 min-w-[260px] rounded-xl p-4" style={{ border: `1px solid ${c.border}` }}>
                    <h4 className="text-sm font-semibold mb-3" style={{ color: c.textPrimary }}>Field settings</h4>
                    {!selected && (
                        <p className="text-sm" style={{ color: c.textMuted }}>Select a field on the canvas to edit it, or add a new one from the toolbar.</p>
                    )}
                    {isText && selected && (
                        <div className="flex flex-col gap-3">
                            <TextInput
                                label="Text / token"
                                value={(selected as fabric.Textbox).text || ""}
                                onChange={(v) => {
                                    (selected as fabric.Textbox).set("text", v);
                                    fabricCanvasRef.current?.requestRenderAll();
                                    commit();
                                }}
                            />
                            <Select
                                label="Insert token"
                                placeholder="Insert a bound field..."
                                data={TOKEN_OPTIONS}
                                value={null}
                                onChange={(v) => {
                                    if (!v) return;
                                    const box = selected as fabric.Textbox;
                                    box.set("text", `${box.text || ""}${v}`);
                                    fabricCanvasRef.current?.requestRenderAll();
                                    commit();
                                }}
                            />
                            <Select
                                label="Font family"
                                data={FONT_FAMILY_OPTIONS}
                                value={(selected as any).fontFamily ?? "Roboto"}
                                onChange={(v) => {
                                    if (!v) return;
                                    (selected as any).set("fontFamily", v);
                                    fabricCanvasRef.current?.requestRenderAll();
                                    commit();
                                }}
                            />
                            <NumberInput
                                label="Font size"
                                value={(selected as any).fontSize}
                                onChange={(v) => {
                                    if (v === "") return;
                                    (selected as any).set("fontSize", v);
                                    fabricCanvasRef.current?.requestRenderAll();
                                    commit();
                                }}
                            />
                            <div>
                                <label className="block text-sm font-medium mb-1.5" style={{ color: c.textPrimary }}>Color</label>
                                <input
                                    type="color"
                                    value={(selected as any).fill || "#11224E"}
                                    onChange={(e) => {
                                        (selected as any).set("fill", e.target.value);
                                        fabricCanvasRef.current?.requestRenderAll();
                                        commit();
                                    }}
                                    className="h-9 w-16 rounded-lg cursor-pointer"
                                    style={{ border: `1px solid ${c.border}` }}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1.5" style={{ color: c.textPrimary }}>Alignment</label>
                                <SegmentedControl
                                    fullWidth
                                    data={[{ label: "Left", value: "left" }, { label: "Center", value: "center" }, { label: "Right", value: "right" }]}
                                    value={(selected as any).textAlign}
                                    onChange={(v) => {
                                        (selected as any).set("textAlign", v);
                                        fabricCanvasRef.current?.requestRenderAll();
                                        commit();
                                    }}
                                />
                            </div>
                            <Checkbox
                                label="Bold"
                                checked={(selected as any).fontWeight === "bold"}
                                onChange={(checked) => {
                                    (selected as any).set("fontWeight", checked ? "bold" : "normal");
                                    fabricCanvasRef.current?.requestRenderAll();
                                    commit();
                                }}
                            />
                        </div>
                    )}
                    {isQr && selected && (
                        <div className="flex flex-col gap-3">
                            <Select
                                label="Bound value"
                                description="Usually the verification URL - what the QR code links to."
                                data={[{ value: "{{verificationUrl}}", label: "Verification URL" }, { value: "{{verificationCode}}", label: "Verification code (text only)" }]}
                                value={selData.qrText}
                                onChange={(v) => {
                                    if (!v) return;
                                    (selected as any).data = { ...selData, qrText: v };
                                    commit();
                                }}
                            />
                            <p className="text-xs" style={{ color: c.textMuted }}>Drag the bottom-right handle to resize. A real scannable QR is generated at issue time.</p>
                        </div>
                    )}
                    {isBackground && selected && (
                        <div className="flex flex-col gap-3">
                            <p className="text-sm" style={{ color: c.textMuted }}>
                                Drag to reposition, drag a corner to resize. Fills the canvas by default - crop/reposition as needed.
                            </p>
                            <Button variant="outline" color="gray" onClick={resetBackgroundFill}>Reset to fill canvas</Button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
