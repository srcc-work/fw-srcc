"use client";
import { useEffect, useMemo, useState } from "react";
import { Select, MultiSelect, TextInput, Button, Loader, Text, Progress, Group } from "@mantine/core";
import { IconUserCircle, IconUsers, IconUsersGroup } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";

const GRADES = [
    "1st Grade", "2nd Grade", "3rd Grade", "4th Grade", "5th Grade", "6th Grade",
    "7th Grade", "8th Grade", "9th Grade", "10th Grade", "11th Grade", "12th Grade",
];
const BOARDS = ["CBSE", "ICSE", "State Board", "IGCSE", "IB", "Other"];
const SUBJECT_OPTIONS = [
    "Maths", "Science", "English", "Hindi", "Social Studies",
    "Computer Science", "Physics", "Chemistry", "Biology", "Others",
];
// Same time bands used on landing's Book-a-Demo/Teach-With-Us forms, reused here
// for consistency — no separate student-specific set exists.
const TIME_SLOT_OPTIONS = ["7 - 10 am", "10 am - 12 pm", "3 - 6 pm", "6 - 9 pm", "9 pm - 12 am"];

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));

type BatchSize = "solo" | "duo" | "squad";
const BATCH_SIZE_OPTIONS: { value: BatchSize; label: string; hint: string; icon: typeof IconUserCircle }[] = [
    { value: "solo", label: "Solo", hint: "1:1 with your teacher", icon: IconUserCircle },
    { value: "duo", label: "Duo", hint: "Small group of 2", icon: IconUsers },
    { value: "squad", label: "Squad", hint: "Group of up to 4", icon: IconUsersGroup },
];

interface SubjectSlot {
    id: string;
    subject: string;
}

export function LearningPreferencesSection({ token }: { token?: string }) {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [grade, setGrade] = useState<string>("");
    const [board, setBoard] = useState<string>("");
    const [subjectSlots, setSubjectSlots] = useState<SubjectSlot[]>([]);
    const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
    const [batchSize, setBatchSize] = useState<BatchSize>("solo");
    const [preferredTime, setPreferredTime] = useState<string>("");
    const [parentName, setParentName] = useState("");
    const [parentPhone, setParentPhone] = useState("");

    useEffect(() => {
        if (!token) return;
        (async () => {
            try {
                const res = await apiFetch("/student/preferences", token);
                if (res.preference) {
                    setGrade(res.preference.grade || "");
                    setBoard(res.preference.boardPreferred || "");
                    setBatchSize((res.preference.batchSizePreference as BatchSize) || "solo");
                    setPreferredTime(res.preference.demoTimeSlot || "");
                    setParentName(res.preference.parentName || "");
                    setParentPhone(res.preference.parentPhone || "");
                }
                setSubjectSlots(res.subjectSlots || []);
                setSelectedSubjects((res.subjectSlots || []).map((s: SubjectSlot) => s.subject));
            } catch (err: any) {
                notifications.show({ title: "Error", message: err.message, color: "red" });
            } finally {
                setLoading(false);
            }
        })();
    }, [token]);

    const completionPct = useMemo(() => {
        const checks = [
            !!grade,
            !!board,
            selectedSubjects.length > 0,
            !!batchSize,
            !!preferredTime,
            !!parentName,
            !!parentPhone,
        ];
        return Math.round((checks.filter(Boolean).length / checks.length) * 100);
    }, [grade, board, selectedSubjects, batchSize, preferredTime, parentName, parentPhone]);

    const handleSaveProfile = async () => {
        if (!token || !grade) return;
        if (parentPhone.trim() && !isValidIndianPhone(parentPhone)) {
            notifications.show({
                title: "Invalid phone number",
                message: "Enter a valid 10-digit mobile number (e.g. 98765 43210).",
                color: "red",
            });
            return;
        }
        setSaving(true);
        try {
            await apiFetch("/student/preferences", token, {
                method: "POST",
                body: JSON.stringify({
                    grade,
                    boardPreferred: board || undefined,
                    batchSizePreference: batchSize,
                    demoTimeSlot: preferredTime || undefined,
                    parentName: parentName || undefined,
                    parentPhone: parentPhone || undefined,
                }),
            });
            notifications.show({ title: "Saved", message: "Learning preferences updated.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    const handleSyncSubjects = async () => {
        if (!token) return;
        setSaving(true);
        try {
            const existingSubjects = subjectSlots.map((s) => s.subject);
            const toAdd = selectedSubjects.filter((s) => !existingSubjects.includes(s));
            const toRemove = subjectSlots.filter((s) => !selectedSubjects.includes(s.subject));

            for (const subject of toAdd) {
                await apiFetch("/student/subject-slots", token, {
                    method: "POST",
                    body: JSON.stringify({ subject, grade, availability: {} }),
                });
            }
            for (const slot of toRemove) {
                await apiFetch(`/student/subject-slots/${slot.id}`, token, { method: "DELETE" });
            }

            const res = await apiFetch("/student/preferences", token);
            setSubjectSlots(res.subjectSlots || []);
            notifications.show({ title: "Saved", message: "Subjects updated.", color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-10">
                <Loader size="sm" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <Group justify="space-between" mb={6}>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Profile Completion</h3>
                    <Text size="sm" fw={700} c={completionPct === 100 ? "teal" : "sky"}>
                        {completionPct}%
                    </Text>
                </Group>
                <Progress value={completionPct} color={completionPct === 100 ? "teal" : "sky"} radius="xl" size="sm" />
                <Text size="xs" c="dimmed" mt={6}>
                    A complete profile helps admins place you into the right batch faster.
                </Text>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8 space-y-8">
                <div>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Grade &amp; Board</h3>
                    <Text size="sm" c="dimmed" mb="md">
                        This is what admins see when placing you into a batch.
                    </Text>
                    <div className="grid gap-4 md:grid-cols-2">
                        <Select label="Class" data={GRADES} value={grade} onChange={(v) => setGrade(v || "")} placeholder="Select grade" />
                        <Select label="Board" data={BOARDS} value={board} onChange={(v) => setBoard(v || "")} placeholder="Select board" />
                    </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Preferred Batch Size</h3>
                    <Text size="sm" c="dimmed" mb="md">
                        Used as your default when admins allocate a new batch for you.
                    </Text>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {BATCH_SIZE_OPTIONS.map((opt) => {
                            const Icon = opt.icon;
                            const active = batchSize === opt.value;
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setBatchSize(opt.value)}
                                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-4 text-center transition-colors ${
                                        active
                                            ? "border-sky-500 bg-sky-50 dark:bg-sky-900/20 dark:border-sky-600"
                                            : "border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                                    }`}
                                >
                                    <Icon size={22} className={active ? "text-sky-600 dark:text-sky-400" : "text-slate-400"} />
                                    <span className={`text-sm font-semibold ${active ? "text-sky-700 dark:text-sky-400" : "text-slate-700 dark:text-slate-300"}`}>
                                        {opt.label}
                                    </span>
                                    <span className="text-xs text-slate-500">{opt.hint}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-6">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Preferred Class Time</h3>
                    <Text size="sm" c="dimmed" mb="md">
                        Your general availability - admins try to schedule around this when possible.
                    </Text>
                    <Select
                        data={TIME_SLOT_OPTIONS}
                        value={preferredTime}
                        onChange={(v) => setPreferredTime(v || "")}
                        placeholder="Select a time band"
                    />
                </div>

                <div className="mt-2 flex justify-end">
                    <Button onClick={handleSaveProfile} loading={saving} disabled={!grade} size="sm">
                        Save
                    </Button>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Subjects</h3>
                <Text size="sm" c="dimmed" mb="md">
                    Subjects you&apos;d like tutoring for. Weekly timing is scheduled by the admin team once you&apos;re placed in a batch.
                </Text>
                <MultiSelect
                    data={SUBJECT_OPTIONS}
                    value={selectedSubjects}
                    onChange={setSelectedSubjects}
                    placeholder="Select subjects"
                />
                <div className="mt-4 flex justify-end">
                    <Button onClick={handleSyncSubjects} loading={saving} disabled={!grade} size="sm">
                        Save Subjects
                    </Button>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Parent / Guardian Details</h3>
                <Text size="sm" c="dimmed" mb="md">
                    Contact info admins use to reach a parent or guardian about your classes.
                </Text>
                <div className="grid gap-4 md:grid-cols-2">
                    <TextInput label="Parent / Guardian Name" placeholder="Full name" value={parentName} onChange={(e) => setParentName(e.currentTarget.value)} />
                    <TextInput label="Parent / Guardian Phone" placeholder="+91 XXXXX XXXXX" value={parentPhone} onChange={(e) => setParentPhone(e.currentTarget.value)} />
                </div>
                <div className="mt-4 flex justify-end">
                    <Button onClick={handleSaveProfile} loading={saving} disabled={!grade} size="sm">
                        Save
                    </Button>
                </div>
            </div>
        </div>
    );
}
