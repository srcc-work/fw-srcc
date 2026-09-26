"use client";
import { useMemo, useState } from "react";
import { Hat1, Plus, UserMultiple4, LabelPercent1, Pencil1, Trash1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
import { Button } from "@/components/ui/Button";
import { FilterPills } from "@/components/ui/FilterPills";
import { Chip } from "@/components/ui/Chip";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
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
        <Modal opened={opened} onClose={onClose} title={editing ? "Edit Cohort" : "New Cohort"} size="lg" placement="drawer" noPadding>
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

export default function AdminCohortsPage() {
    const { session } = useAdmin();
    const c = useThemeColors();
    const notifications = useNotifications();
    const token = session?.access_token || "";
    const [modalOpened, setModalOpened] = useState(false);
    const [editing, setEditing] = useState<Cohort | null>(null);
    const [gradeFilter, setGradeFilter] = useState<string>("all");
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

    const filteredCohorts = useMemo(
        () => (gradeFilter === "all" ? cohortList : cohortList.filter((co) => co.grade === gradeFilter)),
        [cohortList, gradeFilter],
    );

    const columns: ManagementTableColumn<Cohort>[] = [
        {
            key: "name",
            label: "Cohort",
            render: (co) => (
                <div>
                    <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>{co.name}</p>
                    {co.description && <p className="text-xs line-clamp-1" style={{ color: c.textMuted }}>{co.description}</p>}
                </div>
            ),
        },
        { key: "grade", label: "Grade", render: (co) => <span className="text-sm">{co.grade}</span> },
        {
            key: "subjects",
            label: "Subjects",
            render: (co) => <span className="text-sm" style={{ color: c.textMuted }}>{co.subjects.join(" · ")}</span>,
        },
        { key: "fee", label: "Monthly fee", render: (co) => <span className="text-sm font-semibold tabular-nums">₹{co.fee}</span> },
        { key: "status", label: "Status", render: (co) => <Chip tone={co.isActive ? "success" : "neutral"}>{co.isActive ? "Active" : "Inactive"}</Chip> },
    ];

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

    const openNew = () => { setEditing(null); setModalOpened(true); };

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1200px] mx-auto space-y-6">
                <p className="text-sm max-w-3xl" style={{ color: c.textMuted }}>
                    Cohorts are the standing programs students enroll into (e.g. Achiever XI, Pace XII) - each has a
                    fixed subject list, grade, and monthly fee. A batch picks a cohort and gets a section name; several
                    sections of one cohort can run in parallel.
                </p>

                {!isLoading && cohortList.length > 0 && (
                    <StatStrip>
                        <StatCard label="Total Cohorts" value={stats.total} hint="Configured programs" icon={<Hat1 size={20} />} delay={0.05} />
                        <StatCard label="Active" value={stats.active} hint="Offered for new sections" icon={<UserMultiple4 size={20} />} delay={0.1} />
                        <StatCard label="Subjects Covered" value={stats.subjects} hint="Distinct subjects across cohorts" icon={<LabelPercent1 size={20} />} delay={0.15} />
                    </StatStrip>
                )}

                {!isLoading && cohortList.length === 0 ? (
                    <div className="rounded-2xl p-10 text-center" style={{ border: `1px solid ${c.border}` }}>
                        <p className="text-sm mb-4" style={{ color: c.textMuted }}>No cohorts yet.</p>
                        <div className="flex items-center justify-center gap-2.5">
                            <Button variant="outline" loading={seeding} onClick={handleSeed}>Seed default cohorts</Button>
                            <Button color="primary" onClick={openNew}>Add Cohort</Button>
                        </div>
                    </div>
                ) : (
                    <ManagementTable
                        rows={filteredCohorts}
                        columns={columns}
                        getId={(co) => co.id}
                        getSearchText={(co) => `${co.name} ${co.grade} ${co.subjects.join(" ")}`}
                        searchPlaceholder="Search cohorts..."
                        emptyMessage="No cohorts match these filters."
                        isLoading={isLoading}
                        onRowClick={(co) => { setEditing(co); setModalOpened(true); }}
                        toolbar={
                            <div className="flex items-center gap-3 flex-wrap">
                                <FilterPills
                                    value={gradeFilter}
                                    onChange={setGradeFilter}
                                    options={[
                                        { value: "all", label: "All", count: cohortList.length },
                                        ...gradeOptions.map((g) => ({ value: g, label: g, count: cohortList.filter((co) => co.grade === g).length })),
                                    ]}
                                />
                                <Button leftSection={<Plus size={16} />} onClick={openNew}>Add Cohort</Button>
                            </div>
                        }
                        renderActions={(co) => (
                            <div className="flex items-center gap-1.5">
                                <Tooltip label="Edit cohort">
                                    <button type="button" onClick={(e) => { e.stopPropagation(); setEditing(co); setModalOpened(true); }} className="rounded-lg p-1.5 text-white hover:opacity-90" style={{ backgroundColor: c.textMuted }} aria-label="Edit cohort">
                                        <Pencil1 size={15} />
                                    </button>
                                </Tooltip>
                                <Tooltip label="Delete cohort">
                                    <button type="button" onClick={(e) => { e.stopPropagation(); setDeleteTarget(co); }} className="rounded-lg p-1.5 text-white hover:opacity-90" style={{ backgroundColor: colors.danger }} aria-label="Delete cohort">
                                        <Trash1 size={15} />
                                    </button>
                                </Tooltip>
                            </div>
                        )}
                    />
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
