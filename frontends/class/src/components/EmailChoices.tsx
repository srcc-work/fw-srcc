"use client";
// Identical in teach and class: change both.
import { useState } from "react";
import useSWR from "swr";
import { Switch } from "@/components/ui/FormFields";
import { apiFetch } from "@/lib/portal";
import { useNotifications } from "@/lib/toast";

const CHOICES = [
    { key: "REMINDERS", title: "Class reminders", hint: "Up to 15 minutes before each class." },
    { key: "TIMETABLE", title: "Timetable and batch changes", hint: "When a class moves, or a batch changes." },
    { key: "TESTS", title: "Tests", hint: "New tests and results." },
    { key: "ANNOUNCEMENTS", title: "Announcements", hint: "Notices from the office." },
];
const PATH = "/email-preferences/me";

export function EmailChoices({ token }: { token?: string }) {
    const notifications = useNotifications();
    const { data, error, mutate } = useSWR(token ? [PATH, token] : null, ([url, t]: [string, string]) => apiFetch(url, t));
    const [saving, setSaving] = useState<string | null>(null);
    const save = async (choice: string, on: boolean) => {
        setSaving(choice);
        try {
            await mutate(await apiFetch(PATH, token!, { method: "PUT", body: JSON.stringify({ choice, on }) }), { revalidate: false });
        } catch (err: any) { notifications.show({ color: "red", message: err.message || "Could not save." }); } finally { setSaving(null); }
    };
    if (error) return <p className="text-sm text-red-600">Could not load your email settings. Please refresh the page.</p>;
    return (
        <div className="space-y-3">
            <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {CHOICES.map((c) => (
                    <li key={c.key} className="px-4 py-3">
                        <Switch label={c.title} description={c.hint} checked={!!data?.choices?.[c.key]} disabled={!data || saving !== null} onChange={(on) => save(c.key, on)} />
                    </li>
                ))}
            </ul>
            <p className="text-xs text-[var(--text-muted)]">Emails about fees, salary, admission and your account are always sent.</p>
        </div>
    );
}
