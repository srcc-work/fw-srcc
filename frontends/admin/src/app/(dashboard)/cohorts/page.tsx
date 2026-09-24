"use client";
import { useMemo, useState } from "react";
import { Hat1, Plus, UserMultiple4, LabelPercent1, Search1, Filter, Pencil1, Trash1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { StatCard } from "@/components/ui/StatCard";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Tooltip } from "@/components/ui/Tooltip";
import { TextInput, NumberInput, Textarea, Select, SegmentedControl, Switch, TagsInput, Divider } from "@/components/ui/FormFields";
import { useForm } from "@/lib/useForm";
import { useNotifications } from "@/lib/toast";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import {
    SlotScheduleEditor,
    slotsFromSubjectSchedule,
    buildSubjectScheduleFromSlots,
    makeManualSlot,
    ScheduleSlotDef,
} from "../batches/components/SlotScheduleEditor";
import type { Cohort } from "../batches/types";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface FormValues {
    name: string;
    grade: string;
    subjects: string[];
    fee: number;
    description: string;
    recordingEnabled: boolean;
    recordingExpiryDays: number;
    recordingMode: "livekit" | "client" | "economy";
    whiteboardMode: "whiteboard" | "screenshare";
    isActive: boolean;
}

function useThemeColors() {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    return isDark ? colors.dark : colors;
}

function CohortFormModal({
    opened,
    onClose,
    token,
    onSaved,
    editing,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    onSaved: () => void;
    editing: Cohort | null;
}) {
    const [saving, setSaving] = useState(false);
    const [scheduleSlots, setScheduleSlots] = useState<ScheduleSlotDef[]>(
        slotsFromSubjectSchedule(editing?.subjectSchedule || null),
    );
    const notifications = useNotifications();
    const c = useThemeColors();

    const form = useForm<FormValues>({
        initialValues: {
            name: editing?.name || "",
            grade: editing?.grade || "",
            subjects: editing?.subjects || [],
            fee: editing?.fee ?? 0,
            description: editing?.description || "",
            recordingEnabled: editing?.recordingEnabled ?? true,
            recordingExpiryDays: editing?.recordingExpiryDays ?? 28,
            recordingMode: editing?.recordingMode ?? "client",
            whiteboardMode: editing?.whiteboardMode ?? "screenshare",
            isActive: editing?.isActive ?? true,
        },
        validate: {
            name: (v) => (!v.trim() ? "Cohort name is required" : null),
            grade: (v) => (!v.trim() ? "Grade is required" : null),
            subjects: (v) => (v.length === 0 ? "Add at least one subject" : null),
            fee: (v) => (v < 0 ? "Fee can't be negative" : null),
            recordingExpiryDays: (v, values) =>
                values.recordingEnabled && (!v || v < 1) ? "Enter a positive number of days" : null,
        },
    });

    const handleSubmit = async (values: FormValues) => {
        setSaving(true);
        try {
            await apiFetch(editing ? `/admin/cohorts/${editing.id}` : "/admin/cohorts", token, {
                method: "POST",
                body: JSON.stringify({
                    name: values.name.trim(),
                    grade: values.grade.trim(),
                    subjects: values.subjects,
                    fee: values.fee,
                    description: values.description || undefined,
                    subjectSchedule: scheduleSlots.length > 0 ? buildSubjectScheduleFromSlots(scheduleSlots, {}) : null,
                    recordingEnabled: values.recordingEnabled,
                    recordingExpiryDays: values.recordingExpiryDays,
                    recordingMode: values.recordingMode,
                    whiteboardMode: values.whiteboardMode,
                    isActive: values.isActive,
                }),
            });
            notifications.show({ title: "Saved", message: "Cohort saved.", color: "teal" });
            form.reset();
            setScheduleSlots([]);
            onSaved();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title={editing ? "Edit Cohort" : "New Cohort"} size="900px" noPadding>
            <form onSubmit={form.onSubmit(handleSubmit)} className="flex flex-col flex-1 min-h-0">
                <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
                    <TextInput label="Cohort name" placeholder="e.g. Achiever XI" required {...form.getInputProps("name")} />
                    <div className="grid grid-cols-2 gap-3.5">
                        <TextInput label="Grade" placeholder="e.g. XI" required {...form.getInputProps("grade")} />
                        <NumberInput label="Monthly fee (₹)" min={0} required {...form.getInputProps("fee")} />
                    </div>
                    <TagsInput
                        label="Subjects"
                        placeholder="Type a subject and press Enter"
                        required
                        value={form.values.subjects}
                        onChange={(v) => form.setFieldValue("subjects", v)}
                        error={form.errors.subjects}
                    />
                    <Textarea
                        label="Description"
                        placeholder="Optional - internal note about this cohort"
                        minRows={2}
                        {...form.getInputProps("description")}
                    />

                    {form.values.subjects.length > 0 && (
                        <>
                            <Divider label="Weekly schedule template (optional)" />
                            <p className="text-xs -mt-2" style={{ color: c.textMuted }}>
                                A starting point for new sections created under this cohort - teachers are assigned
                                per section at creation time, not here.
                            </p>
                            <SlotScheduleEditor
                                slots={scheduleSlots}
                                slotTeachers={{}}
                                onAssignTeacher={() => {}}
                                onTimeChange={(id, field, value) =>
                                    setScheduleSlots((prev) => prev.map((s) => (s.id === id ? { ...s, [field]: value } : s)))
                                }
                                onDayChange={(id, day) =>
                                    setScheduleSlots((prev) => prev.map((s) => (s.id === id ? { ...s, day } : s)))
                                }
                                onSubjectChange={(id, subject) =>
                                    setScheduleSlots((prev) => prev.map((s) => (s.id === id ? { ...s, subject } : s)))
                                }
                                onRemoveSlot={(id) => setScheduleSlots((prev) => prev.filter((s) => s.id !== id))}
                                onAddSlot={() => setScheduleSlots((prev) => [...prev, makeManualSlot(form.values.subjects)])}
                                subjectOptions={form.values.subjects}
                                selectedTeachers={[]}
                                ready={false}
                            />
                        </>
                    )}

                    <Divider label="Recording" />
                    <p className="text-xs -mt-2" style={{ color: c.textMuted }}>
                        Controls whether classes in every section created from this cohort get recorded at all.
                        Applies from a section&apos;s creation onward - editing this cohort later never changes
                        sections that already exist.
                    </p>
                    <Switch
                        label="Record classes for sections created from this cohort"
                        checked={form.values.recordingEnabled}
                        onChange={(v) => form.setFieldValue("recordingEnabled", v)}
                    />
                    {form.values.recordingEnabled && (
                        <NumberInput
                            label="Delete recordings after (days)"
                            min={1}
                            max={365}
                            {...form.getInputProps("recordingExpiryDays")}
                        />
                    )}

                    <div>
                        <p className="text-sm font-medium mb-1" style={{ color: c.textPrimary }}>Recording Mode</p>
                        <SegmentedControl
                            fullWidth
                            value={form.values.recordingMode}
                            onChange={(v) => form.setFieldValue("recordingMode", v as "livekit" | "client" | "economy")}
                            data={[
                                { label: "Client-side (browser)", value: "client" },
                                { label: "LiveKit egress", value: "livekit" },
                                { label: "Economy (screenshare only)", value: "economy" },
                            ]}
                        />
                        {form.values.recordingMode === "economy" && (
                            <p className="text-xs mt-1" style={{ color: c.textMuted }}>
                                Only the screenshare gets recorded — camera/mic streams keep playing live for
                                everyone as normal, they just aren&apos;t saved. Saved audio is a client-side
                                mix of the teacher&apos;s mic and every student&apos;s mic. Zero LiveKit
                                egress cost, same as Client-side.
                            </p>
                        )}
                    </div>

                    <div>
                        <p className="text-sm font-medium mb-1" style={{ color: c.textPrimary }}>Whiteboard Mode</p>
                        <SegmentedControl
                            fullWidth
                            value={form.values.whiteboardMode}
                            onChange={(v) => form.setFieldValue("whiteboardMode", v as "whiteboard" | "screenshare")}
                            data={[
                                { label: "Screenshare", value: "screenshare" },
                                { label: "Whiteboard (live sync)", value: "whiteboard" },
                            ]}
                        />
                    </div>

                    <Switch
                        label="Active (offered when creating new sections)"
                        checked={form.values.isActive}
                        onChange={(v) => form.setFieldValue("isActive", v)}
                    />
                </div>
                <div className="flex items-center justify-end gap-2.5 p-4 shrink-0" style={{ borderTop: `1px solid ${c.border}` }}>
                    <Button variant="outline" color="gray" onClick={onClose} disabled={saving} type="button">Cancel</Button>
                    <Button type="submit" color="primary" loading={saving}>Save</Button>
                </div>
            </form>
        </Modal>
    );
}

function CohortCard({ cohort, onEdit, onDelete }: { cohort: Cohort; onEdit: () => void; onDelete: () => void }) {
    const c = useThemeColors();
    return (
        <div className="rounded-2xl p-4" style={{ border: `1px solid ${c.border}`, backgroundColor: c.surfaceCard }}>
            <div className="flex items-start justify-between mb-2">
                <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold" style={{ color: c.textPrimary }}>{cohort.name}</span>
                        <span
                            className="text-xs font-medium rounded-md px-1.5 py-0.5"
                            style={{ backgroundColor: colors.secondary, color: "#FFFFFF" }}
                        >
                            {cohort.grade}
                        </span>
                        {!cohort.isActive && (
                            <span className="text-xs font-medium rounded-md px-1.5 py-0.5" style={{ backgroundColor: "#E2E8F0", color: "#64748B" }}>
                                Inactive
                            </span>
                        )}
                    </div>
                    {cohort.description && <p className="text-xs mt-1" style={{ color: c.textMuted }}>{cohort.description}</p>}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <Tooltip label="Edit cohort">
                        <button
                            onClick={onEdit}
                            className="rounded-lg p-1.5 hover:opacity-90 text-white"
                            style={{ backgroundColor: c.textMuted }}
                            aria-label="Edit cohort"
                        >
                            <Pencil1 size={15} />
                        </button>
                    </Tooltip>
                    <Tooltip label="Delete cohort">
                        <button
                            onClick={onDelete}
                            className="rounded-lg p-1.5 hover:opacity-90 text-white"
                            style={{ backgroundColor: colors.danger }}
                            aria-label="Delete cohort"
                        >
                            <Trash1 size={15} />
                        </button>
                    </Tooltip>
                </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-3">
                {cohort.subjects.map((s) => (
                    <span key={s} className="text-xs font-medium rounded-md px-1.5 py-0.5" style={{ backgroundColor: `${colors.primary}0D`, color: c.textMuted }}>
                        {s}
                    </span>
                ))}
            </div>
            <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>₹{cohort.fee}/month per student</p>
        </div>
    );
}

export default function AdminCohortsPage() {
    const { session } = useAdmin();
    const c = useThemeColors();
    const notifications = useNotifications();
    const token = session?.access_token || "";
    const [modalOpened, setModalOpened] = useState(false);
    const [editing, setEditing] = useState<Cohort | null>(null);
    const [search, setSearch] = useState("");
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<Cohort | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [seeding, setSeeding] = useState(false);

    const { data, isLoading, mutate } = useSWR(token ? ["/admin/cohorts", token] : null, swrFetcher);
    const cohortList: Cohort[] = data?.cohorts || [];

    const gradeOptions = useMemo(
        () => Array.from(new Set(cohortList.map((c) => c.grade))).sort(),
        [cohortList],
    );

    const stats = useMemo(() => {
        const subjectSet = new Set(cohortList.flatMap((c) => c.subjects));
        return { total: cohortList.length, active: cohortList.filter((c) => c.isActive).length, subjects: subjectSet.size };
    }, [cohortList]);

    const filteredCohorts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return cohortList.filter((c) => {
            if (q && !c.name.toLowerCase().includes(q)) return false;
            if (gradeFilter && c.grade !== gradeFilter) return false;
            return true;
        });
    }, [cohortList, search, gradeFilter]);

    const handleDelete = async (id: string) => {
        setDeleting(true);
        try {
            await apiFetch(`/admin/cohorts/${id}`, token, { method: "DELETE" });
            notifications.show({ title: "Deleted", message: "Cohort removed.", color: "gray" });
            setDeleteTarget(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
        }
    };

    const handleSeed = async () => {
        setSeeding(true);
        try {
            await apiFetch("/admin/cohorts/seed-defaults", token, { method: "POST" });
            notifications.show({ title: "Seeded", message: "Default cohorts added.", color: "teal" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSeeding(false);
        }
    };

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                <div className="flex items-start justify-between gap-4 mb-5">
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        Cohorts are the standing programs students enroll into (e.g. Achiever XI, Pace XII) - each has a
                        fixed subject list, grade, and monthly fee. Creating a batch picks a cohort and gives it a
                        section name; multiple sections of the same cohort can run in parallel.
                    </p>
                    <Button leftSection={<Plus size={16} />} color="primary" onClick={() => { setEditing(null); setModalOpened(true); }} className="shrink-0">
                        Add Cohort
                    </Button>
                </div>

                {isLoading && (
                    <div className="flex justify-center items-center min-h-[200px]">
                        <div className="w-8 h-8 rounded-full border-2 border-slate-200 dark:border-slate-700 border-t-[#11224E] dark:border-t-slate-300 animate-spin" />
                    </div>
                )}

                {!isLoading && cohortList.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
                        <StatCard label="Total Cohorts" value={stats.total} hint="Configured programs" icon={<Hat1 size={20} />} delay={0.05} />
                        <StatCard label="Active" value={stats.active} hint="Offered for new sections" icon={<UserMultiple4 size={20} />} delay={0.1} />
                        <StatCard label="Subjects Covered" value={stats.subjects} hint="Distinct subjects across cohorts" icon={<LabelPercent1 size={20} />} delay={0.15} />
                    </div>
                )}

                {!isLoading && cohortList.length === 0 && (
                    <div className="rounded-2xl p-10 text-center" style={{ border: `1px solid ${c.border}` }}>
                        <p className="text-sm mb-4" style={{ color: c.textMuted }}>No cohorts yet.</p>
                        <div className="flex items-center justify-center gap-2.5">
                            <Button variant="outline" loading={seeding} onClick={handleSeed}>Seed default cohorts</Button>
                            <Button color="primary" onClick={() => { setEditing(null); setModalOpened(true); }}>Add Cohort</Button>
                        </div>
                    </div>
                )}

                {!isLoading && cohortList.length > 0 && (
                    <>
                        <div className="rounded-2xl p-4 mb-5" style={{ border: `1px solid ${c.border}` }}>
                            <div className="flex items-end gap-3.5 flex-wrap">
                                <TextInput
                                    label="Search"
                                    placeholder="Cohort name..."
                                    leftSection={<Search1 size={14} />}
                                    value={search}
                                    onChange={setSearch}
                                    style={{ minWidth: 200 }}
                                />
                                <Select
                                    label="Grade"
                                    placeholder="All grades"
                                    data={gradeOptions}
                                    value={gradeFilter}
                                    onChange={setGradeFilter}
                                    clearable
                                    style={{ minWidth: 150 }}
                                />
                                <Button
                                    leftSection={<Filter size={16} />}
                                    variant="outline"
                                    onClick={() => { setSearch(""); setGradeFilter(null); }}
                                >
                                    Reset
                                </Button>
                            </div>
                        </div>

                        {filteredCohorts.length === 0 ? (
                            <div className="flex flex-col p-12 rounded-2xl text-center items-center justify-center min-h-[200px]" style={{ backgroundColor: c.surfaceCard, border: `1px solid ${c.border}` }}>
                                <p className="text-sm" style={{ color: c.textMuted }}>No cohorts match these filters.</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                {filteredCohorts.map((cohort) => (
                                    <CohortCard
                                        key={cohort.id}
                                        cohort={cohort}
                                        onEdit={() => { setEditing(cohort); setModalOpened(true); }}
                                        onDelete={() => setDeleteTarget(cohort)}
                                    />
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>

            <CohortFormModal
                key={editing?.id || "new"}
                opened={modalOpened}
                onClose={() => setModalOpened(false)}
                token={token}
                editing={editing}
                onSaved={() => { setModalOpened(false); mutate(); }}
            />

            <ConfirmModal
                opened={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={() => deleteTarget && handleDelete(deleteTarget.id)}
                loading={deleting}
                title="Delete cohort?"
                message={`Delete "${deleteTarget?.name}"? This cannot be undone. If it still has active sections, you'll need to end those first.`}
                confirmLabel="Delete"
            />
        </div>
    );
}
