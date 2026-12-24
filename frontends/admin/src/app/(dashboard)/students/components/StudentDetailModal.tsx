"use client";
import { useState, useEffect, useRef } from "react";
import useSWR from "swr";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Pencil1, Check, Close, Comment1, Hat1, FileText } from "@tailgrids/icons";

// Indian mobile: optional +91 prefix, then 10 digits starting 6-9, checked
// with whitespace/dashes stripped first (placeholder is "+91 XXXXX XXXXX").
const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;
const isValidIndianPhone = (v: string) => INDIAN_PHONE_REGEX.test(v.replace(/[\s-]/g, ""));
import { apiFetch } from "@/lib/portal";
import { STATE_OPTIONS } from "@/lib/indianStates";
import { useRouter } from "next/navigation";
import { AccountStatusBadge } from "@/components/AccountStatusBadge";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";
import { TextInput, Select, Switch } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { AdmissionFields } from "@/components/people/AdmissionFields";
import { EMPTY_ADMISSION, toAdmissionForm } from "@/lib/admission";
import { fmtDate } from "@/lib/format";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentDetail {
    id: string;
    fullName: string;
    email: string;
    avatarUrl: string | null;
    phone: string | null;
    location: string | null;
    state?: string | null;
    preferredLanguage: string | null;
    flexibleHours: boolean;
    isBanned: boolean;
    suspendedUntil: string | null;
    batches: {
        id: string;
        name: string;
        subject: string;
        grade: string;
        teacherName: string;
        cohortId: string;
        sectionName: string;
    }[];
    payments: { id: string; amount: number; status: string; createdAt: string; paidAt: string | null }[];
    totalPaid: number;
}

interface EditForm {
    fullName: string;
    phone: string;
    location: string;
    state: string;
    preferredLanguage: string;
    flexibleHours: boolean;
}

function InfoField({ label, value }: { label: string; value: string }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    return (
        <div>
            <p className="text-xs font-semibold uppercase mb-0.5" style={{ color: c.textMuted }}>{label}</p>
            <p className="text-sm font-medium" style={{ color: c.textPrimary }}>{value}</p>
        </div>
    );
}

function Badge({ children, color, variant = "light" }: { children: React.ReactNode; color: string; variant?: "light" | "outline" }) {
    return (
        <span
            className="inline-flex items-center shrink-0 whitespace-nowrap text-xs font-medium rounded-full px-2 py-0.5"
            style={
                variant === "outline"
                    ? { backgroundColor: "transparent", color, border: `1px solid ${color}66` }
                    : { backgroundColor: color, color: "#fff" }
            }
        >
            {children}
        </span>
    );
}

export function StudentDetailModal({
    opened,
    onClose,
    token,
    studentId,
    startInEditMode,
    onSaved,
    embedded = false,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    studentId: string | null;
    startInEditMode?: boolean;
    onSaved?: () => void;
    /** Render inline (master-detail pane) instead of inside a drawer Modal. */
    embedded?: boolean;
}) {
    const router = useRouter();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState<EditForm | null>(null);

    const { data, isLoading, mutate } = useSWR(
        opened && token && studentId ? [`/admin/students/${studentId}`, token] : null,
        swrFetcher,
    );
    const student: StudentDetail | null = data?.student || null;
    const { data: admissionData, mutate: mutateAdmission } = useSWR(
        opened && token && studentId ? [`/admin/students/${studentId}/admission`, token] : null,
        swrFetcher,
    );
    const profile: Record<string, any> | null = admissionData?.profile ?? null;
    const [admission, setAdmission] = useState(EMPTY_ADMISSION);
    // While someone is editing, a background refresh must not replace what they typed.
    const seeded = useRef<{ admission?: string | null; form?: string | null }>({});
    useEffect(() => {
        if (!admissionData || (editing && seeded.current.admission === studentId)) return;
        seeded.current.admission = studentId;
        setAdmission(toAdmissionForm(admissionData.profile));
    }, [admissionData, editing, studentId]);

    useEffect(() => {
        if (opened) setEditing(!!startInEditMode);
    }, [opened, startInEditMode, studentId]);

    useEffect(() => {
        if (student && !(editing && seeded.current.form === student.id)) {
            seeded.current.form = student.id;
            setForm({
                fullName: student.fullName,
                phone: student.phone || "",
                location: student.location || "",
                state: student.state || "",
                preferredLanguage: student.preferredLanguage || "",
                flexibleHours: student.flexibleHours,
            });
        }
    }, [student, editing]);

    const handleSave = async () => {
        if (!studentId || !form) return;
        if (form.phone.trim() && !isValidIndianPhone(form.phone)) {
            notifications.show({ title: "Invalid phone number", message: "Enter a valid 10-digit mobile number (e.g. 98765 43210).", color: "red" });
            return;
        }
        setSaving(true);
        try {
            await apiFetch(`/admin/students/${studentId}`, token, {
                method: "PATCH",
                body: JSON.stringify({
                    fullName: form.fullName,
                    phone: form.phone || null,
                    location: form.location || null,
                    state: form.state || null,
                    preferredLanguage: form.preferredLanguage || null,
                    flexibleHours: form.flexibleHours,
                }),
            });
            await apiFetch(`/admin/students/${studentId}/admission`, token, { method: "PUT", body: JSON.stringify(admission) });
            mutateAdmission();
            notifications.show({ title: "Saved", message: "Student profile updated.", color: "teal" });
            setEditing(false);
            mutate();
            onSaved?.();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSaving(false);
        }
    };

    const body = (
        <>
            {isLoading && (
                <div className="flex items-center justify-center flex-1 py-24">
                    <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin dark:border-slate-700" />
                </div>
            )}

            {!isLoading && student && (
                <div className="flex flex-col" style={{ height: "100%" }}>
                    {/* Fixed header */}
                    <div className="shrink-0 px-8 py-6" style={{ borderBottom: `1px solid ${c.border}` }}>
                        <div className="flex items-center gap-4">
                            <Avatar name={student.fullName} avatarUrl={student.avatarUrl} size={72} className="font-semibold text-2xl" />
                            <div className="min-w-0 flex-1">
                                <p className="font-extrabold text-xl truncate" style={{ color: c.textPrimary }}>{student.fullName}</p>
                                <p className="text-sm truncate" style={{ color: c.textMuted }}>{student.email}</p>
                                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                    <Badge color="#64748B" variant="outline">{profile?.admissionNumber ?? `ID ${shortId(student.id)}`}</Badge>
                                    <AccountStatusBadge isBanned={student.isBanned} suspendedUntil={student.suspendedUntil} />
                                    {student.flexibleHours && <Badge color={colors.success}>Flexible timing</Badge>}
                                </div>
                            </div>
                            {!embedded && <Button variant="outline" color="gray" onClick={onClose}>Close</Button>}
                        </div>
                    </div>

                    {/* Scrollable body */}
                    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
                        {!editing ? (
                            <div className="grid grid-cols-1 gap-6 items-start">
                                <div className="rounded-2xl p-4" style={{ border: `1px solid ${c.border}` }}>
                                    <p className="text-xs font-semibold uppercase mb-3" style={{ color: c.textMuted }}>Profile</p>
                                    <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-3">
                                        <InfoField label="Phone" value={student.phone || "-"} />
                                        <InfoField label="Location" value={student.location || "-"} />
<InfoField label="State / UT" value={student.state || "-"} />
                                        <InfoField label="Preferred Language" value={student.preferredLanguage || "-"} />
                                        <InfoField label="Session" value={profile?.sessionName || "-"} />
                                        <InfoField label="Date of birth" value={fmtDate(profile?.dateOfBirth)} />
                                        <InfoField label="Blood group" value={profile?.bloodGroup || "-"} />
                                        <InfoField label="Course" value={profile?.courseName || "-"} />
                                        <InfoField label="School" value={profile?.schoolName || "-"} />
                                        <InfoField label="Address" value={[profile?.address, profile?.city, profile?.pincode].filter(Boolean).join(", ") || "-"} />
                                        <InfoField label="Referred by" value={profile?.referredByName || "-"} />
                                    </div>
                                </div>
                                <div className="rounded-2xl p-4" style={{ border: `1px solid ${c.border}` }}>
                                    <p className="text-xs font-semibold uppercase mb-3" style={{ color: c.textMuted }}>Family</p>
                                    <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-3">
                                        {([["Father", "father"], ["Mother", "mother"]] as const).map(([label, k]) => (
                                            <InfoField key={k} label={label} value={[profile?.[`${k}Name`], profile?.[`${k}Phone`], profile?.[`${k}Email`], profile?.[`${k}Occupation`]].filter(Boolean).join(", ") || "-"} />
                                        ))}
                                        <InfoField label="Emergency contact" value={[profile?.emergencyContactName, profile?.emergencyContactPhone].filter(Boolean).join(", ") || "-"} />
                                    </div>
                                </div>

                                <div className="flex flex-col gap-6">
                                    <div className="rounded-2xl p-5" style={{ border: `1px solid ${c.border}` }}>
                                        <div className="flex items-center gap-1.5 mb-4">
                                            <Hat1 size={14} style={{ color: c.textMuted }} />
                                            <p className="text-xs font-semibold uppercase" style={{ color: c.textMuted }}>Batches ({student.batches.length})</p>
                                        </div>
                                        {student.batches.length === 0 ? (
                                            <p className="text-sm" style={{ color: c.textMuted }}>Not enrolled in any batch yet.</p>
                                        ) : (
                                            <div className="flex flex-col gap-2">
                                                {student.batches.map((b) => (
                                                    <div key={b.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg" style={{ backgroundColor: c.surface }}>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>{b.subject} - {b.grade}</p>
                                                            <p className="text-xs" style={{ color: c.textMuted }}>{b.teacherName} · {b.name}</p>
                                                        </div>
                                                        {b.sectionName && <Badge color="#64748B" variant="outline">Section {b.sectionName}</Badge>}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="rounded-2xl p-5" style={{ border: `1px solid ${c.border}` }}>
                                        <div className="flex items-center justify-between mb-4">
                                            <div className="flex items-center gap-1.5">
                                                <FileText size={14} style={{ color: c.textMuted }} />
                                                <p className="text-xs font-semibold uppercase" style={{ color: c.textMuted }}>Payments ({student.payments.length})</p>
                                            </div>
                                            <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>Total Paid: ₹{student.totalPaid}</p>
                                        </div>
                                        {student.payments.length === 0 ? (
                                            <p className="text-sm" style={{ color: c.textMuted }}>No payments recorded.</p>
                                        ) : (
                                            <div className="flex flex-col gap-2">
                                                {student.payments.slice(0, 8).map((p) => (
                                                    <div key={p.id} className="flex items-center justify-between">
                                                        <span className="text-xs" style={{ color: c.textMuted }}>
                                                            {new Date(p.paidAt || p.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                                        </span>
                                                        <Badge color={p.status === "paid" ? colors.success : p.status === "failed" ? colors.danger : "#64748B"}>
                                                            {p.status}
                                                        </Badge>
                                                        <span className="text-xs font-semibold" style={{ color: c.textPrimary }}>₹{p.amount}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : (
                            form && (
                                <div className="flex flex-col gap-3" style={{ maxWidth: 640 }}>
                                    <TextInput label="Full name" value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} />
                                    <div className="grid grid-cols-2 gap-3">
                                        <TextInput label="Phone" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
                                        <TextInput label="Location" value={form.location} onChange={(v) => setForm({ ...form, location: v })} />
<Select label="State / UT" placeholder="Select a state (optional)" clearable value={form.state || null} onChange={(v) => setForm({ ...form, state: v || "" })} data={STATE_OPTIONS} />
                                    </div>
                                    <TextInput label="Preferred language" value={form.preferredLanguage} onChange={(v) => setForm({ ...form, preferredLanguage: v })} />
                                    <Switch
                                        label="Flexible with timing"
                                        description="Skip schedule-conflict warnings for this student when allocating them to a batch - they've said they can accommodate overlapping demand."
                                        checked={form.flexibleHours}
                                        onChange={(v) => setForm({ ...form, flexibleHours: v })}
                                    />
                                    <AdmissionFields value={admission} onChange={setAdmission} />
                                </div>
                            )
                        )}
                    </div>

                    {/* Fixed footer */}
                    <div className="flex items-center justify-between shrink-0 px-8 py-4" style={{ borderTop: `1px solid ${c.border}` }}>
                        {!editing ? (
                            <>
                                <Button variant="outline" leftSection={<Comment1 size={16} />} onClick={() => router.push(`/chat?newId=${student.id}`)}>
                                    Message
                                </Button>
                                <Button leftSection={<Pencil1 size={16} />} color="primary" onClick={() => setEditing(true)}>
                                    Edit
                                </Button>
                            </>
                        ) : (
                            <>
                                <Button variant="outline" color="gray" leftSection={<Close size={16} />} onClick={() => setEditing(false)} disabled={saving}>
                                    Cancel
                                </Button>
                                <Button leftSection={<Check size={16} />} color="primary" loading={saving} onClick={handleSave}>
                                    Save Changes
                                </Button>
                            </>
                        )}
                    </div>
                </div>
            )}
        </>
    );

    if (embedded) return <div className="flex h-full min-h-0 flex-col">{body}</div>;
    return (
        <Modal opened={opened} onClose={onClose} title="Student record" size="lg" noPadding>
            {body}
        </Modal>
    );
}
