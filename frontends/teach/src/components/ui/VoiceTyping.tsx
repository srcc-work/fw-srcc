"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Microphone1 } from "@tailgrids/icons";

const getRecognition = () => (typeof window === "undefined" ? null : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null);
const noSubscribe = () => () => {};

/** "Speak" button for a text field, using the browser's own speech recognition.
 * Renders nothing where the browser has none (e.g. Firefox). */
export function VoiceTyping({ value, onChange, lang = "en-IN" }: { value: string; onChange: (v: string) => void; lang?: string }) {
    const supported = useSyncExternalStore(noSubscribe, () => !!getRecognition(), () => false);
    const [listening, setListening] = useState(false);
    const [failed, setFailed] = useState(false);
    const session = useRef<any>(null);
    // Read the latest value when a phrase lands, so typing while speaking is kept.
    const latest = useRef({ value, onChange });
    useEffect(() => { latest.current = { value, onChange }; });
    useEffect(() => () => session.current?.abort(), []);
    if (!supported) return null;

    const toggle = () => {
        if (listening) { session.current?.stop(); return; }
        const rec = new (getRecognition())();
        rec.lang = lang;
        rec.continuous = true;
        rec.onresult = (e: any) => {
            for (let i = e.resultIndex; i < e.results.length; i++) {
                if (!e.results[i].isFinal) continue;
                const { value: v, onChange: set } = latest.current;
                const next = `${v}${v && !/\s$/.test(v) ? " " : ""}${e.results[i][0].transcript.trim()}`;
                latest.current.value = next;
                set(next);
            }
        };
        rec.onerror = (e: any) => { if (e.error !== "no-speech" && e.error !== "aborted") setFailed(true); };
        rec.onend = () => setListening(false);
        session.current = rec;
        setFailed(false);
        setListening(true);
        rec.start();
    };
    return (
        <button type="button" onClick={toggle} aria-pressed={listening} className={`mb-1 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${listening ? "bg-red-600 text-white" : "text-slate-500 hover:text-[#11224E] dark:hover:text-white"}`}>
            <Microphone1 size={13} />{listening ? "Stop" : failed ? "Allow the microphone, then try again" : "Speak"}
        </button>
    );
}
