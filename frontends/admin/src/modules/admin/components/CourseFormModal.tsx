import React, { useState, useEffect, useRef } from "react";
import { IconX, IconPhoto } from "@tabler/icons-react";
import {
    Modal,
    Button,
    TextInput,
    Select,
    Textarea,
    Stack,
    Grid,
    Group,
    Text,
    Alert,
    ScrollArea,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { shortId } from "@/lib/shortId";
import ScheduleBuilder, {
    WeeklySchedule,
    defaultSchedule,
} from "@/components/ScheduleBuilder";

const SUBJECTS = [
    "English",
    "Science",
    "Maths",
    "Hindi",
    "Social Studies",
    "Others",
];

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    session: any;
    teachers: any[];
    initialData?: any;
}

export default function CourseFormModal({
    isOpen,
    onClose,
    onSuccess,
    session,
    teachers,
    initialData,
}: Props) {
    const [submitting, setSubmitting] = useState(false);
    const [form, setForm] = useState({
        name: "",
        subject: "English",
        language: "English",
        description: "",
        price: "",
        startDate: "",
        endDate: "",
        minDuration: "60",
    });
    const [bannerBase64, setBannerBase64] = useState<string | null>(null);
    const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
    const [schedule, setSchedule] = useState<WeeklySchedule>(defaultSchedule);
    const [teacherSearch, setTeacherSearch] = useState("");
    const [teacherDropdownOpen, setTeacherDropdownOpen] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!isOpen) return;
        if (initialData) {
            setForm({
                name: initialData.name || "",
                subject: initialData.subject || "English",
                language: initialData.language || "English",
                description: initialData.description || "",
                price: initialData.price?.toString() || "",
                startDate: initialData.startDate
                    ? new Date(initialData.startDate)
                          .toISOString()
                          .split("T")[0]
                    : "",
                endDate: initialData.endDate
                    ? new Date(initialData.endDate).toISOString().split("T")[0]
                    : "",
                minDuration: initialData.minDurationMinutes?.toString() || "60",
            });
            setBannerBase64(initialData.bannerBase64 || null);
            let tIds: string[] = [];
            try {
                tIds = JSON.parse(initialData.teacherIdsJsonb || "[]");
            } catch {}
            setSelectedTeacherIds(tIds);
        } else {
            setForm({
                name: "",
                subject: "English",
                language: "English",
                description: "",
                price: "",
                startDate: "",
                endDate: "",
                minDuration: "60",
            });
            setBannerBase64(null);
            setSelectedTeacherIds([]);
            setSchedule(defaultSchedule);
        }
    }, [isOpen, initialData]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => setBannerBase64(reader.result as string);
            reader.readAsDataURL(file);
        }
    };

    const handleSave = async () => {
        if (!form.name || !form.startDate || !form.endDate) {
            notifications.show({
                title: "Missing fields",
                message: "Name, Start Date, and End Date are required.",
                color: "red",
            });
            return;
        }
        setSubmitting(true);
        try {
            const payload = {
                ...form,
                price: parseFloat(form.price) || 0,
                minDurationMinutes: parseInt(form.minDuration) || 60,
                bannerBase64,
                teacherIds: selectedTeacherIds,
                schedule: initialData ? undefined : schedule,
            };
            const res = await apiFetch(
                initialData ? `/courses/${initialData.id}` : "/courses",
                session.access_token,
                {
                    method: initialData ? "PUT" : "POST",
                    body: JSON.stringify(payload),
                },
            );
            if (res.success) {
                notifications.show({
                    title: "Success",
                    message: `Course ${initialData ? "updated" : "created"}.`,
                    color: "green",
                });
                onSuccess();
                onClose();
            } else
                notifications.show({
                    title: "Error",
                    message: res.error || "Failed",
                    color: "red",
                });
        } catch (e: any) {
            notifications.show({
                title: "Error",
                message: e.message,
                color: "red",
            });
        } finally {
            setSubmitting(false);
        }
    };

    const filteredTeachers = teachers.filter(
        (t) =>
            (t.fullName || "")
                .toLowerCase()
                .includes(teacherSearch.toLowerCase()) &&
            !selectedTeacherIds.includes(t.id),
    );
    const sectionLabel = (label: string) => (
        <Text
            fw={600}
            size="sm"
            mb="sm"
            style={{
                color: "var(--primary)",
                borderLeft: "3px solid var(--primary)",
                paddingLeft: 10,
                textTransform: "uppercase" as const,
                letterSpacing: "0.05em",
            }}
        >
            {label}
        </Text>
    );

    const inputClasses = {
        input: "h-11 px-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] focus:bg-[var(--surface-card)] focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm text-[var(--text-primary)]",
    };
    const textareaClasses = {
        input: "p-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] focus:bg-[var(--surface-card)] focus:border-sky-500 focus:ring-4 focus:ring-sky-500/10 transition-all text-sm text-[var(--text-primary)]",
    };

    return (
        <Modal
            opened={isOpen}
            onClose={onClose}
            title={
                <Text
                    fw={700}
                    size="lg"
                    style={{ color: "var(--text-primary)" }}
                >
                    {initialData ? "Edit Course" : "Create New Course"}
                </Text>
            }
            size={1100}
            radius="lg"
            centered
            styles={{
                content: {
                    display: "flex",
                    flexDirection: "column",
                    maxHeight: "calc(100vh - 40px)",
                    maxWidth: "calc(100vw - 40px)",
                    backgroundColor: "var(--surface-card)",
                    color: "var(--text-primary)",
                },
                header: {
                    backgroundColor: "var(--surface-card)",
                    color: "var(--text-primary)",
                },
                body: {
                    padding: 0,
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                    minHeight: 0,
                    backgroundColor: "var(--surface-card)",
                },
            }}
        >
            <div
                style={{
                    flex: 1,
                    overflowY: "auto",
                    minHeight: 0,
                    padding: "24px",
                }}
            >
                <Stack gap="lg">
                    <div>
                        {sectionLabel("Basic Details")}
                        <Grid>
                            <Grid.Col span={6}>
                                <TextInput
                                    classNames={inputClasses}
                                    label="Course Name"
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            name: e.target.value,
                                        })
                                    }
                                    placeholder="e.g. Advanced Physics 101"
                                    required
                                />
                            </Grid.Col>
                            <Grid.Col span={6}>
                                <Select
                                    classNames={inputClasses}
                                    label="Subject"
                                    value={form.subject}
                                    onChange={(v) =>
                                        setForm({
                                            ...form,
                                            subject: v || "English",
                                        })
                                    }
                                    data={SUBJECTS}
                                />
                            </Grid.Col>
                            <Grid.Col span={6}>
                                <Select
                                    classNames={inputClasses}
                                    label="Language"
                                    value={form.language}
                                    onChange={(v) =>
                                        setForm({
                                            ...form,
                                            language: v || "English",
                                        })
                                    }
                                    data={["English", "Hindi", "Others"]}
                                />
                            </Grid.Col>
                            <Grid.Col span={6}>
                                <TextInput
                                    classNames={inputClasses}
                                    label="Price (INR)"
                                    type="number"
                                    value={form.price}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            price: e.target.value,
                                        })
                                    }
                                    placeholder="4999"
                                />
                            </Grid.Col>
                            <Grid.Col span={12}>
                                <Textarea
                                    classNames={textareaClasses}
                                    label="Description"
                                    value={form.description}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            description: e.target.value,
                                        })
                                    }
                                    placeholder="What will students learn?"
                                    minRows={3}
                                    autosize
                                />
                            </Grid.Col>
                        </Grid>
                    </div>

                    <Grid>
                        <Grid.Col span={6}>
                            {sectionLabel("Banner Image")}
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                style={{
                                    height: 160,
                                    borderRadius: 12,
                                    border: bannerBase64
                                        ? "2px dashed var(--primary)"
                                        : "2px dashed var(--border)",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    cursor: "pointer",
                                    overflow: "hidden",
                                    backgroundColor: "var(--surface)",
                                }}
                            >
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    style={{ display: "none" }}
                                    onChange={handleFileChange}
                                />
                                {bannerBase64 ? (
                                    <img
                                        src={bannerBase64}
                                        alt="Preview"
                                        style={{
                                            width: "100%",
                                            height: "100%",
                                            objectFit: "cover",
                                        }}
                                    />
                                ) : (
                                    <Stack align="center" gap={4}>
                                        <IconPhoto
                                            size={32}
                                            color="var(--border)"
                                        />
                                        <Text
                                            size="sm"
                                            style={{
                                                color: "var(--text-muted)",
                                            }}
                                        >
                                            Click to upload banner
                                        </Text>
                                    </Stack>
                                )}
                            </div>
                        </Grid.Col>
                        <Grid.Col span={6}>
                            {sectionLabel("Assign Teachers")}
                            <div style={{ position: "relative" }}>
                                <TextInput
                                    classNames={inputClasses}
                                    placeholder="Search teachers..."
                                    value={teacherSearch}
                                    onChange={(e) => {
                                        setTeacherSearch(e.target.value);
                                        setTeacherDropdownOpen(true);
                                    }}
                                    onFocus={() => setTeacherDropdownOpen(true)}
                                    onBlur={() =>
                                        setTimeout(
                                            () => setTeacherDropdownOpen(false),
                                            150,
                                        )
                                    }
                                />
                                {teacherDropdownOpen &&
                                    filteredTeachers.length > 0 && (
                                        <div
                                            style={{
                                                position: "absolute",
                                                top: "100%",
                                                left: 0,
                                                right: 0,
                                                zIndex: 100,
                                                marginTop: 4,
                                                backgroundColor:
                                                    "var(--surface-card)",
                                                border: "1px solid var(--border)",
                                                borderRadius: 10,
                                                boxShadow:
                                                    "0 4px 16px rgba(0,0,0,0.08)",
                                                maxHeight: 200,
                                                overflowY: "auto",
                                            }}
                                        >
                                            {filteredTeachers.map((t) => (
                                                <div
                                                    key={t.id}
                                                    onMouseDown={() => {
                                                        setSelectedTeacherIds([
                                                            ...selectedTeacherIds,
                                                            t.id,
                                                        ]);
                                                        setTeacherSearch("");
                                                        setTeacherDropdownOpen(
                                                            false,
                                                        );
                                                    }}
                                                    style={{
                                                        padding: "8px 14px",
                                                        cursor: "pointer",
                                                        borderBottom:
                                                            "1px solid var(--border)",
                                                    }}
                                                >
                                                    <Text
                                                        size="sm"
                                                        fw={600}
                                                        style={{
                                                            color: "var(--text-primary)",
                                                        }}
                                                    >
                                                        {t.fullName} <Text span size="xs" c="dimmed" ff="monospace">[{shortId(t.id)}]</Text>
                                                    </Text>
                                                    <Text
                                                        size="xs"
                                                        style={{
                                                            color: "var(--text-muted)",
                                                        }}
                                                    >
                                                        {[
                                                            t.subject,
                                                            t.preferredLanguage,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(", ") ||
                                                            "No details"}
                                                    </Text>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                            </div>
                            {selectedTeacherIds.length > 0 && (
                                <Group gap={6} mt={8}>
                                    {selectedTeacherIds.map((id) => {
                                        const t = teachers.find(
                                            (t) => t.id === id,
                                        );
                                        if (!t) return null;
                                        return (
                                            <div
                                                key={id}
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: 6,
                                                    padding: "4px 10px",
                                                    backgroundColor:
                                                        "var(--surface)",
                                                    borderRadius: 8,
                                                    fontSize: 12,
                                                    fontWeight: 500,
                                                    color: "var(--primary)",
                                                }}
                                            >
                                                {t.fullName}{" "}
                                                <span style={{ fontFamily: "monospace", opacity: 0.7 }}>[{shortId(t.id)}]</span>
                                                <button
                                                    onClick={() =>
                                                        setSelectedTeacherIds(
                                                            selectedTeacherIds.filter(
                                                                (i) => i !== id,
                                                            ),
                                                        )
                                                    }
                                                    style={{
                                                        background: "none",
                                                        border: "none",
                                                        cursor: "pointer",
                                                        color: "var(--primary)",
                                                        padding: 0,
                                                        display: "flex",
                                                    }}
                                                >
                                                    <IconX size={12} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </Group>
                            )}
                        </Grid.Col>
                    </Grid>

                    <div>
                        {sectionLabel("Duration & Timetable")}
                        <Grid mb="md">
                            <Grid.Col span={4}>
                                <TextInput
                                    classNames={inputClasses}
                                    type="date"
                                    label="Start Date"
                                    value={form.startDate}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            startDate: e.target.value,
                                        })
                                    }
                                    disabled={!!initialData}
                                />
                            </Grid.Col>
                            <Grid.Col span={4}>
                                <TextInput
                                    classNames={inputClasses}
                                    type="date"
                                    label="End Date"
                                    value={form.endDate}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            endDate: e.target.value,
                                        })
                                    }
                                    disabled={!!initialData}
                                />
                            </Grid.Col>
                            <Grid.Col span={4}>
                                <TextInput
                                    classNames={inputClasses}
                                    type="number"
                                    label="Min Duration (mins)"
                                    value={form.minDuration}
                                    onChange={(e) =>
                                        setForm({
                                            ...form,
                                            minDuration: e.target.value,
                                        })
                                    }
                                    disabled={!!initialData}
                                />
                            </Grid.Col>
                        </Grid>
                        {!initialData && (
                            <ScheduleBuilder
                                value={schedule}
                                onChange={setSchedule}
                            />
                        )}
                        {initialData && (
                            <Alert color="yellow" radius="md" variant="light">
                                Course schedule and dates cannot be edited after
                                creation.
                            </Alert>
                        )}
                    </div>
                </Stack>
            </div>

            <Group
                justify="flex-end"
                gap="sm"
                px="xl"
                py="md"
                style={{
                    borderTop: "1px solid var(--border)",
                    backgroundColor: "var(--surface-card)",
                }}
            >
                <Button
                    variant="light"
                    color="gray"
                    onClick={onClose}
                    disabled={submitting}
                >
                    Cancel
                </Button>
                <Button onClick={handleSave} loading={submitting} color="ocean">
                    {initialData ? "Save Changes" : "Create Course"}
                </Button>
            </Group>
        </Modal>
    );
}
