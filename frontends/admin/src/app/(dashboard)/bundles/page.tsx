"use client";
import { useEffect, useMemo, useState } from "react";
import { PageShell } from "@/components/PageShell";
import { IconPackage, IconPlus, IconStarFilled, IconTags, IconSearch, IconFilter, IconAdjustmentsAlt } from "@tabler/icons-react";
import {
    Button,
    Modal,
    NumberInput,
    TextInput,
    Textarea,
    Select,
    SegmentedControl,
    Switch,
    Checkbox,
    Divider,
    Group,
    Stack,
    Text,
    Loader,
    Paper,
    SimpleGrid,
} from "@mantine/core";
import { StatCard } from "@/components/ui/StatCard";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import useSWR from "swr";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { OptionMultiSelect } from "@/components/OptionMultiSelect";
import { SubjectScheduleGrid, SubjectScheduleValue } from "./components/SubjectScheduleGrid";
import { AvailabilityMatrix, AvailabilityMatrixData } from "./components/AvailabilityMatrix";
import { BundleCard } from "./components/BundleCard";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import type { Bundle, BundleType, BatchSize } from "../batches/types";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

const BUNDLE_TYPE_OPTIONS: { value: BundleType; label: string }[] = [
    { value: "individual", label: "Individual subject" },
    { value: "combo", label: "Combo (a few subjects)" },
    { value: "full", label: "Full academic bundle" },
    { value: "language", label: "Language bundle" },
];

const SIZE_LABELS: Record<BatchSize, string> = { solo: "Solo (1:1)", duo: "Duo (1:2)", squad: "Squad (1:4)" };
const SIZES: BatchSize[] = ["solo", "duo", "squad"];

// bundles.subjectSchedule is stored as subject -> day -> {enabled, slots} (the
// same shape ApproveBatchModal's per-subject AvailabilityGrid consumes), but the
// editor UI here works day-first (one row per day, each session tagged with a
// subject) — these convert between the two at the form's load/submit boundary.
function toEditorShape(stored: Bundle["subjectSchedule"]): SubjectScheduleValue {
    const editor: SubjectScheduleValue = {};
    for (const [subject, dayMap] of Object.entries(stored || {})) {
        for (const [day, dayVal] of Object.entries(dayMap || {})) {
            if (!dayVal?.enabled) continue;
            for (const slot of dayVal.slots || []) {
                editor[day] = editor[day] || [];
                editor[day].push({ subject, from: slot.from, to: slot.to });
            }
        }
    }
    return editor;
}

function toStorageShape(editor: SubjectScheduleValue): Bundle["subjectSchedule"] {
    const stored: Bundle["subjectSchedule"] = {};
    for (const [day, slots] of Object.entries(editor)) {
        for (const slot of slots) {
            if (!slot.subject || !slot.from || !slot.to) continue;
            stored[slot.subject] = stored[slot.subject] || {};
            stored[slot.subject][day] = stored[slot.subject][day] || { enabled: true, slots: [] };
            stored[slot.subject][day].slots!.push({ from: slot.from, to: slot.to });
        }
    }
    return stored;
}

function BundleFormModal({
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
    editing: Bundle | null;
}) {
    const [saving, setSaving] = useState(false);
    const [subjectSchedule, setSubjectSchedule] = useState<SubjectScheduleValue>(
        toEditorShape(editing?.subjectSchedule || {}),
    );
    const form = useForm({
        initialValues: {
            name: editing?.name || "",
            description: editing?.description || "",
            subjects: editing?.subjects || [],
            grades: editing?.grades || [],
            boards: editing?.boards || [],
            languages: editing?.languages || [],
            monthlyPrice: editing?.monthlyPrice || 2000,
            listPrice: editing?.listPrice || undefined,
            bundleType: (editing?.bundleType || "combo") as BundleType,
            isFeatured: editing?.isFeatured || false,
            discountType: (editing?.discountType || "") as "" | "percent" | "flat",
            discountValue: editing?.discountValue || undefined,
            // which sizes this bundle offers + their price — defaults to all three at monthlyPrice
            sizeEnabled: {
                solo: editing ? "solo" in editing.pricingBySize : true,
                duo: editing ? "duo" in editing.pricingBySize : true,
                squad: editing ? "squad" in editing.pricingBySize : true,
            } as Record<BatchSize, boolean>,
            sizePrice: {
                solo: editing?.pricingBySize.solo ?? editing?.monthlyPrice ?? 2000,
                duo: editing?.pricingBySize.duo ?? editing?.monthlyPrice ?? 2000,
                squad: editing?.pricingBySize.squad ?? editing?.monthlyPrice ?? 2000,
            } as Record<BatchSize, number>,
            // Every batch created from this bundle inherits these at creation time
            // (see services/scheduling-service preferenceControllers.ts) — kept on
            // by default per product decision.
            recordingEnabled: editing?.recordingEnabled ?? true,
            recordingExpiryDays: editing?.recordingExpiryDays ?? 28,
            // Template value only — batches created from this bundle are
            // pre-filled with it but stay independently editable afterward
            // (see services/scheduling-service preferenceControllers.ts).
            recordingMode: (editing?.recordingMode ?? "client") as "livekit" | "client",
        },
        validate: {
            name: (v) => (!v ? "Bundle name is required" : null),
            subjects: (v) => (v.length === 0 ? "Select at least one subject" : null),
            grades: (v) => (v.length === 0 ? "Select at least one grade" : null),
            monthlyPrice: (v) => (v <= 0 ? "Price must be greater than 0" : null),
            discountValue: (v, values) =>
                values.discountType && (!v || v <= 0) ? "Enter a discount value greater than 0" : null,
            recordingExpiryDays: (v, values) =>
                values.recordingEnabled && (!v || v < 1) ? "Enter a positive number of days" : null,
        },
    });

    const handleSubmit = async (values: typeof form.values) => {
        setSaving(true);
        try {
            const pricingBySize = Object.fromEntries(
                SIZES.filter((sz) => values.sizeEnabled[sz]).map((sz) => [sz, values.sizePrice[sz]]),
            );
            await apiFetch(editing ? `/admin/bundles/${editing.id}` : "/admin/bundles", token, {
                method: "POST",
                body: JSON.stringify({
                    name: values.name,
                    description: values.description || undefined,
                    subjects: values.subjects,
                    grades: values.grades,
                    boards: values.boards,
                    languages: values.languages,
                    monthlyPrice: values.monthlyPrice,
                    listPrice: values.listPrice || null,
                    bundleType: values.bundleType,
                    isFeatured: values.isFeatured,
                    subjectSchedule: toStorageShape(subjectSchedule),
                    pricingBySize,
                    discountType: values.discountType || null,
                    discountValue: values.discountType ? values.discountValue : null,
                    recordingEnabled: values.recordingEnabled,
                    recordingExpiryDays: values.recordingExpiryDays,
                    recordingMode: values.recordingMode,
                }),
            });
            notifications.show({ title: "Saved", message: "Bundle saved.", color: "teal" });
            form.reset();
            onSaved();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            opened={opened}
            onClose={onClose}
            title={editing ? "Edit Bundle" : "New Bundle"}
            size="1100px"
            radius={radii.lg}
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    maxHeight: "calc(100vh - 60px)",
                },
                body: { padding: 0, flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" },
            }}
        >
            <form onSubmit={form.onSubmit(handleSubmit)} style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <div style={{ flex: 1, overflowY: "auto", padding: "var(--mantine-spacing-lg)" }}>
                    <TextInput label="Bundle name" placeholder="e.g. Science Combo - 10th Grade" required mb="sm" {...form.getInputProps("name")} />
                    <Textarea
                        label="Description"
                        placeholder="Optional - shown to students/parents on the course-selection page"
                        autosize
                        minRows={2}
                        mb="sm"
                        {...form.getInputProps("description")}
                    />

                    <Group grow mb="sm">
                        <Select
                            label="Bundle type"
                            data={BUNDLE_TYPE_OPTIONS}
                            allowDeselect={false}
                            {...form.getInputProps("bundleType")}
                        />
                        <Switch
                            mt={24}
                            label="Feature as recommended for this grade"
                            checked={form.values.isFeatured}
                            onChange={(e) => form.setFieldValue("isFeatured", e.currentTarget.checked)}
                        />
                    </Group>

                    <div className="mb-3">
                        <OptionMultiSelect type="subject" label="Subjects" required value={form.values.subjects} onChange={(v) => form.setFieldValue("subjects", v)} />
                    </div>
                    <div className="mb-3">
                        <OptionMultiSelect type="grade" label="Grades" required value={form.values.grades} onChange={(v) => form.setFieldValue("grades", v)} />
                    </div>
                    <div className="mb-3">
                        <OptionMultiSelect type="board" label="Boards (optional)" value={form.values.boards} onChange={(v) => form.setFieldValue("boards", v)} />
                    </div>
                    <div className="mb-3">
                        <OptionMultiSelect type="language" label="Course language (optional)" value={form.values.languages} onChange={(v) => form.setFieldValue("languages", v)} />
                    </div>

                    {form.values.subjects.length > 0 && (
                        <>
                            <Divider label="Weekly schedule, per subject" labelPosition="left" mb="sm" />
                            <Text size="xs" c="dimmed" mb="sm">
                                Suggested sessions for this bundle - admin can still adjust the actual
                                schedule per batch when approving a purchase.
                            </Text>
                            <div className="mb-md">
                                <SubjectScheduleGrid
                                    subjects={form.values.subjects}
                                    value={subjectSchedule}
                                    onChange={setSubjectSchedule}
                                />
                            </div>
                        </>
                    )}

                    <Divider label="Pricing" labelPosition="left" mb="sm" />
                    <Group grow mb="sm">
                        <NumberInput label="Flat monthly price (₹)" min={1} required {...form.getInputProps("monthlyPrice")} />
                        <NumberInput
                            label="List price (₹, optional - shown struck through)"
                            min={1}
                            {...form.getInputProps("listPrice")}
                        />
                    </Group>

                    <Text size="sm" fw={500} mb={4}>Promotional discount (optional)</Text>
                    <Text size="xs" c="dimmed" mb="sm">
                        Applies on top of every size's price above and shows as a "% OFF"/"₹ OFF" ribbon on
                        the student's course-selection page - this is the actual amount charged at checkout,
                        not just a display strike-through.
                    </Text>
                    <Group grow mb="md">
                        <Select
                            label="Discount type"
                            placeholder="No discount"
                            clearable
                            data={[
                                { value: "percent", label: "Percentage off" },
                                { value: "flat", label: "Flat ₹ off" },
                            ]}
                            {...form.getInputProps("discountType")}
                        />
                        <NumberInput
                            label={form.values.discountType === "percent" ? "Discount (%)" : "Discount (₹)"}
                            min={1}
                            max={form.values.discountType === "percent" ? 100 : undefined}
                            disabled={!form.values.discountType}
                            {...form.getInputProps("discountValue")}
                        />
                    </Group>

                    <Text size="sm" fw={500} mb={4}>Batch sizes offered</Text>
                    <Text size="xs" c="dimmed" mb="sm">
                        Uncheck a size to hide it for this bundle. Larger groups are typically priced lower per student.
                    </Text>
                    <Stack gap="xs" mb="md">
                        {SIZES.map((sz) => (
                            <Group key={sz} wrap="nowrap">
                                <Checkbox
                                    label={SIZE_LABELS[sz]}
                                    checked={form.values.sizeEnabled[sz]}
                                    onChange={(e) =>
                                        form.setFieldValue("sizeEnabled", {
                                            ...form.values.sizeEnabled,
                                            [sz]: e.currentTarget.checked,
                                        })
                                    }
                                    style={{ width: 160 }}
                                />
                                <NumberInput
                                    disabled={!form.values.sizeEnabled[sz]}
                                    min={1}
                                    prefix="₹"
                                    value={form.values.sizePrice[sz]}
                                    onChange={(v) =>
                                        form.setFieldValue("sizePrice", {
                                            ...form.values.sizePrice,
                                            [sz]: Number(v) || 0,
                                        })
                                    }
                                    style={{ flex: 1 }}
                                />
                            </Group>
                        ))}
                    </Stack>

                    <Divider label="Recording" labelPosition="left" mb="sm" />
                    <Text size="xs" c="dimmed" mb="sm">
                        Controls whether classes in every batch created from this bundle get recorded
                        (video, audio, whiteboard, chat) at all. Applies from the batch's creation onward -
                        editing this bundle later never changes batches that already exist.
                    </Text>
                    <Switch
                        mb="sm"
                        label="Record classes for batches created from this bundle"
                        checked={form.values.recordingEnabled}
                        onChange={(e) => form.setFieldValue("recordingEnabled", e.currentTarget.checked)}
                    />
                    {form.values.recordingEnabled && (
                        <>
                            <NumberInput
                                label="Delete recordings after (days)"
                                description="Video/audio recordings are permanently deleted this many days after each class ends. Whiteboard and chat history are kept."
                                min={1}
                                max={365}
                                mb="md"
                                {...form.getInputProps("recordingExpiryDays")}
                            />
                            <Text size="sm" fw={500} mb={4}>Recording Mode</Text>
                            <Text size="xs" c="dimmed" mb="xs">
                                Just a starting point — every batch created from this bundle is pre-filled with
                                this choice but can be changed independently at creation or anytime after.
                            </Text>
                            <SegmentedControl
                                fullWidth
                                mb="md"
                                value={form.values.recordingMode}
                                onChange={(v) => form.setFieldValue("recordingMode", v as "livekit" | "client")}
                                data={[
                                    { label: "Client-side (browser)", value: "client" },
                                    { label: "LiveKit egress", value: "livekit" },
                                ]}
                            />
                        </>
                    )}
                </div>
                <Group justify="flex-end" p="md" style={{ borderTop: "1px solid var(--border)", flexShrink: 0 }}>
                    <Button variant="light" color="gray" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button type="submit" color="var(--primary)" loading={saving}>Save</Button>
                </Group>
            </form>
        </Modal>
    );
}

interface RecommendationSettingsShape {
    valueMultiplierWeight: number;
    coverageWeight: number;
    bonusSubjectWeight: number;
    maxBonusSubjectsCounted: number;
    maxRecommendations: number;
    enableVirtualPacks: boolean;
    maxVirtualBonusSubjects: number;
}

function RecommendationSettingsModal({
    opened,
    onClose,
    token,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
}) {
    const [saving, setSaving] = useState(false);
    const { data, isLoading, mutate } = useSWR(
        opened && token ? ["/admin/recommendation-settings", token] : null,
        swrFetcher,
    );
    const settings: RecommendationSettingsShape | undefined = data?.settings;

    const form = useForm<RecommendationSettingsShape>({
        initialValues: settings || {
            valueMultiplierWeight: 40,
            coverageWeight: 40,
            bonusSubjectWeight: 10,
            maxBonusSubjectsCounted: 4,
            maxRecommendations: 3,
            enableVirtualPacks: true,
            maxVirtualBonusSubjects: 2,
        },
    });

    // Re-seed the form whenever the fetched settings actually change (modal
    // reopen, or after a save) — useForm's initialValues only apply once on
    // mount, so without this the fields would stay blank/stale on first load.
    const settingsKey = JSON.stringify(settings);
    useEffect(() => {
        if (settings) form.setValues(settings);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [settingsKey]);

    const handleSubmit = async (values: RecommendationSettingsShape) => {
        setSaving(true);
        try {
            await apiFetch("/admin/recommendation-settings", token, {
                method: "PATCH",
                body: JSON.stringify(values),
            });
            notifications.show({ title: "Saved", message: "Recommendation algorithm settings updated.", color: "teal" });
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal.Root opened={opened} onClose={onClose} size="xl" radius={radii.lg} centered>
            <Modal.Overlay />
            <Modal.Content>
                <Modal.Header>
                    <Modal.Title>
                        <Group gap="xs">
                            <IconAdjustmentsAlt size={18} />
                            <Text fw={700}>Recommendation Algorithm</Text>
                        </Group>
                    </Modal.Title>
                    <Modal.CloseButton />
                </Modal.Header>

                {isLoading ? (
                    <div className="flex justify-center py-8"><Loader size="sm" color="blue" /></div>
                ) : (
                    <form onSubmit={form.onSubmit(handleSubmit)}>
                        <Modal.Body style={{ maxHeight: "60vh", overflowY: "auto" }}>
                            <Text size="xs" c="dimmed" mb="md">
                                Tunes how "Recommended for You" on the student course-selection page scores and
                                ranks bundles against each student's demo subjects (Flex Value Points). Changes
                                apply to every student immediately.
                            </Text>

                            <Text size="sm" fw={600} mb={4}>Scoring weights</Text>
                            <Text size="xs" c="dimmed" mb="sm">
                                How much each factor contributes to a bundle's score - raise a weight to make that
                                factor matter more when ranking recommendations.
                            </Text>
                            <Stack gap="sm" mb="md">
                                <NumberInput
                                    label="Value multiplier weight"
                                    description="Rewards bundles that cost less than buying subjects individually"
                                    min={0}
                                    max={200}
                                    {...form.getInputProps("valueMultiplierWeight")}
                                />
                                <NumberInput
                                    label="Demo-subject coverage weight"
                                    description="Rewards bundles that cover more of what the student actually demoed for"
                                    min={0}
                                    max={200}
                                    {...form.getInputProps("coverageWeight")}
                                />
                                <Group grow>
                                    <NumberInput
                                        label="Bonus-subject weight"
                                        description="Points per extra subject beyond the demo subjects"
                                        min={0}
                                        max={100}
                                        {...form.getInputProps("bonusSubjectWeight")}
                                    />
                                    <NumberInput
                                        label="Max bonus subjects counted"
                                        description="Caps how many bonus subjects can contribute points"
                                        min={0}
                                        max={10}
                                        {...form.getInputProps("maxBonusSubjectsCounted")}
                                    />
                                </Group>
                            </Stack>

                            <Divider label="Result limits" labelPosition="left" mb="sm" />
                            <NumberInput
                                label="Max recommendations shown"
                                min={1}
                                max={10}
                                mb="md"
                                {...form.getInputProps("maxRecommendations")}
                            />

                            <Divider label="Virtual (suggested) packs" labelPosition="left" mb="sm" />
                            <Text size="xs" c="dimmed" mb="sm">
                                When no real bundle fully covers a student's demo subjects, a virtual pack can be
                                synthesized from real individual-subject pricing plus subjects that already
                                co-occur with theirs in other bundles at that grade - never a fabricated discount.
                            </Text>
                            <Switch
                                label="Allow virtual (suggested) packs"
                                checked={form.values.enableVirtualPacks}
                                onChange={(e) => form.setFieldValue("enableVirtualPacks", e.currentTarget.checked)}
                                mb="sm"
                            />
                            <NumberInput
                                label="Max bonus subjects in a virtual pack"
                                min={0}
                                max={5}
                                disabled={!form.values.enableVirtualPacks}
                                {...form.getInputProps("maxVirtualBonusSubjects")}
                            />
                        </Modal.Body>

                        <Group
                            justify="flex-end"
                            p="md"
                            style={{ borderTop: "1px solid var(--mantine-color-default-border)" }}
                        >
                            <Button variant="light" color="gray" onClick={onClose} disabled={saving}>Cancel</Button>
                            <Button type="submit" color="var(--primary)" loading={saving}>Save</Button>
                        </Group>
                    </form>
                )}
            </Modal.Content>
        </Modal.Root>
    );
}

export default function AdminBundlesPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const [modalOpened, setModalOpened] = useState(false);
    const [editing, setEditing] = useState<Bundle | null>(null);
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState<string | null>(null);
    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [featuredOnly, setFeaturedOnly] = useState(false);
    const [settingsModalOpened, setSettingsModalOpened] = useState(false);

    const { data, isLoading, mutate } = useSWR(token ? ["/admin/bundles", token] : null, swrFetcher);
    const bundleList: Bundle[] = data?.bundles || [];

    const { data: matrixData, isLoading: matrixLoading } = useSWR(
        token ? ["/admin/bundles/availability-matrix", token] : null,
        swrFetcher,
    );
    const availabilityMatrix: AvailabilityMatrixData | undefined = matrixData?.success
        ? { timeSlots: matrixData.timeSlots, matrix: matrixData.matrix }
        : undefined;

    const bundleStats = useMemo(() => {
        const featured = bundleList.filter((b) => b.isFeatured).length;
        const subjectSet = new Set(bundleList.flatMap((b) => b.subjects));
        return { total: bundleList.length, featured, subjects: subjectSet.size };
    }, [bundleList]);

    const subjectOptions = useMemo(
        () => Array.from(new Set(bundleList.flatMap((b) => b.subjects))).sort(),
        [bundleList],
    );

    const filteredBundles = useMemo(() => {
        const q = search.trim().toLowerCase();
        return bundleList.filter((b) => {
            if (q && !b.name.toLowerCase().includes(q)) return false;
            if (typeFilter && b.bundleType !== typeFilter) return false;
            if (subjectFilter && !b.subjects.includes(subjectFilter)) return false;
            if (featuredOnly && !b.isFeatured) return false;
            return true;
        });
    }, [bundleList, search, typeFilter, subjectFilter, featuredOnly]);

    const [deleteTarget, setDeleteTarget] = useState<Bundle | null>(null);
    const [deleting, setDeleting] = useState(false);

    const handleDelete = async (id: string) => {
        setDeleting(true);
        try {
            await apiFetch(`/admin/bundles/${id}`, token, { method: "DELETE" });
            notifications.show({ title: "Deleted", message: "Bundle removed.", color: "gray" });
            setDeleteTarget(null);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setDeleting(false);
        }
    };

    return (
        <PageShell
            title="Bundles"
            icon={<IconPackage size={20} />}
            actions={
                <Group gap="sm">
                    <Button
                        variant="default"
                        leftSection={<IconAdjustmentsAlt size={16} />}
                        onClick={() => setSettingsModalOpened(true)}
                    >
                        Recommendation Algorithm
                    </Button>
                    <Button leftSection={<IconPlus size={16} />} color="var(--primary)" onClick={() => { setEditing(null); setModalOpened(true); }}>
                        Add Bundle
                    </Button>
                </Group>
            }
        >
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                <Text size="sm" c="dimmed" mb="lg">
                    Manage academic packages, pricing tiers, and enrollment groups. A bundle is a flat
                    monthly pricing package covering one or more subjects/grades - batch creation picks a
                    bundle instead of a raw subject+grade, and students pay the bundle&apos;s monthly price
                    for everything it covers.
                </Text>

                {isLoading && <div className="flex justify-center items-center min-h-[200px]"><Loader color="blue" /></div>}

                {!isLoading && bundleList.length > 0 && (
                    <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md" mb="lg">
                        <StatCard label="Total Bundles" value={bundleStats.total} hint="Live pricing packages" icon={<IconPackage size={20} />} delay={0.05} />
                        <StatCard label="Featured" value={bundleStats.featured} hint="Recommended to students" icon={<IconStarFilled size={20} />} delay={0.1} />
                        <StatCard label="Subjects Covered" value={bundleStats.subjects} hint="Distinct subjects across bundles" icon={<IconTags size={20} />} delay={0.15} />
                    </SimpleGrid>
                )}

                {!isLoading && bundleList.length === 0 && (
                    <Paper withBorder p="xl" radius={radii.lg} style={{ textAlign: "center", borderColor: "var(--border)" }}>
                        <Text size="sm" c="dimmed">No bundles yet. Add one to get started.</Text>
                    </Paper>
                )}

                {!isLoading && bundleList.length > 0 && (
                    <>
                        <Paper radius="lg" p="md" mb="lg" style={{ border: "1px solid var(--border)" }}>
                            <Group align="flex-end" gap="md" wrap="wrap">
                                <TextInput
                                    label="Search"
                                    placeholder="Bundle name..."
                                    leftSection={<IconSearch size={14} />}
                                    value={search}
                                    onChange={(e) => setSearch(e.currentTarget.value)}
                                    style={{ minWidth: 200 }}
                                />
                                <Select
                                    label="Type"
                                    placeholder="All Types"
                                    data={BUNDLE_TYPE_OPTIONS}
                                    value={typeFilter}
                                    onChange={setTypeFilter}
                                    clearable
                                    style={{ minWidth: 170 }}
                                />
                                <Select
                                    label="Subject"
                                    placeholder="All Subjects"
                                    data={subjectOptions}
                                    value={subjectFilter}
                                    onChange={setSubjectFilter}
                                    clearable
                                    style={{ minWidth: 170 }}
                                />
                                <Switch
                                    mt={22}
                                    label="Featured only"
                                    checked={featuredOnly}
                                    onChange={(e) => setFeaturedOnly(e.currentTarget.checked)}
                                />
                                <Button
                                    leftSection={<IconFilter size={16} />}
                                    variant="default"
                                    onClick={() => { setSearch(""); setTypeFilter(null); setSubjectFilter(null); setFeaturedOnly(false); }}
                                >
                                    Reset
                                </Button>
                            </Group>
                        </Paper>

                        {filteredBundles.length === 0 ? (
                            <div className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] p-12 rounded-xl text-center items-center justify-center min-h-[240px]">
                                <IconPackage size={40} className="text-[var(--text-muted)] opacity-50 mb-3" />
                                <Text c="dimmed" size="sm">No bundles match these filters.</Text>
                            </div>
                        ) : (
                            <SimpleGrid cols={{ base: 1, md: 2, xl: 3 }} spacing="md">
                                {filteredBundles.map((b) => (
                                    <BundleCard
                                        key={b.id}
                                        bundle={b}
                                        onEdit={() => { setEditing(b); setModalOpened(true); }}
                                        onDelete={() => setDeleteTarget(b)}
                                    />
                                ))}
                            </SimpleGrid>
                        )}
                    </>
                )}

                {!isLoading && bundleList.length > 0 && (
                    <div className="mt-6">
                        <AvailabilityMatrix data={availabilityMatrix} loading={matrixLoading} />
                    </div>
                )}
            </div>

            <BundleFormModal
                key={editing?.id || "new"}
                opened={modalOpened}
                onClose={() => setModalOpened(false)}
                token={token}
                editing={editing}
                onSaved={() => {
                    setModalOpened(false);
                    mutate();
                }}
            />

            <RecommendationSettingsModal
                opened={settingsModalOpened}
                onClose={() => setSettingsModalOpened(false)}
                token={token}
            />

            <ConfirmModal
                opened={!!deleteTarget}
                onClose={() => setDeleteTarget(null)}
                onConfirm={() => deleteTarget && handleDelete(deleteTarget.id)}
                loading={deleting}
                title="Delete bundle?"
                message={
                    deleteTarget && deleteTarget.activeBatchCount > 0
                        ? `"${deleteTarget.name}" has ${deleteTarget.activeBatchCount} active batch${deleteTarget.activeBatchCount === 1 ? "" : "es"}. Deleting it will also delete those batches and everything under them — students, teachers, schedules, and classes. This cannot be undone.`
                        : `Delete "${deleteTarget?.name}"? This cannot be undone.`
                }
                confirmLabel="Delete"
            />
        </PageShell>
    );
}
