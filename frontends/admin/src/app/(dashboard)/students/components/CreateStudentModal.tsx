"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { UserMultiple1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { apiFetch } from "@/lib/portal";
import { STATE_OPTIONS } from "@/lib/indianStates";
import { colors } from "@/theme/tokens";
import { StepForm } from "@/components/ui/StepForm";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, Select, SegmentedControl, NumberInput } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { AdmissionFields } from "@/components/people/AdmissionFields";
import { EMPTY_ADMISSION } from "@/lib/admission";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface BatchOption {
    id: string;
    name: string; // includes the subject-slot, e.g. "Achiever XI - A (Economics)"
    sectionName: string | null;
    maxStudents: number | null;
    cohortId: string;
    cohortName: string;
    fee: number;
    studentCount: number;
}

interface FormState {
    fullName: string;
    email: string;
    phone: string;
    state: string;
    batchId: string;
    feeMode: "cohort" | "custom" | "free";
    customAmount: number | "";
}

const EMPTY_FORM: FormState = {
    fullName: "", email: "", phone: "", state: "", batchId: "",
    feeMode: "cohort", customAmount: "",
};

/** Admin-direct "walk-in" enrollment (CLAUDE.md: skips counselling/
 * registration-fee/approval - admin picks a batch and the account gets
 * created + enrolled + fee-planned in one call). Same invite-link,
 * self-set-password pattern as the self-serve approval path - never an
 * admin-set temp password. */
export function CreateStudentModal({
    opened,
    onClose,
    token,
    onCreated,
    initial,
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    onCreated?: () => void;
    /** Details already known, from an enquiry. */
    initial?: { fullName: string; email: string; phone: string };
}) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const [form, setForm] = useState<FormState>(EMPTY_FORM);
    const [admission, setAdmission] = useState(EMPTY_ADMISSION);
    const [referralCode, setReferralCode] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const { data } = useSWR(
        opened && token ? ["/admin/students/walkin-batch-options", token] : null,
        swrFetcher,
    );
    const batchOptions: BatchOption[] = data?.batches || [];
    // Matches ReviewRegistrationModal's label convention (batch.name already
    // carries the subject, e.g. "Achiever XI - A (Economics)") - a cohort
    // section has one batches row per subject-slot, so a cohort+section-only
    // label would render as identical-looking duplicate options.
    const batchData = batchOptions.map((b) => ({
        value: b.id,
        label: `${b.name}${b.sectionName ? ` - ${b.sectionName}` : ""} (${b.studentCount}/${b.maxStudents ?? "∞"})`,
    }));
    const selectedBatch = batchOptions.find((b) => b.id === form.batchId) || null;

    useEffect(() => {
        if (opened) { setForm({ ...EMPTY_FORM, ...initial }); setAdmission(EMPTY_ADMISSION); setReferralCode(""); setError(null); }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- filled once, when it opens
    }, [opened]);

    const handleCreate = async () => {
        setError(null);
        if (!form.fullName.trim() || !form.email.trim()) {
            setError("Full name and email are required.");
            return;
        }
        if (!form.state) {
            setError("Select a state / UT.");
            return;
        }
        if (!form.batchId) {
            setError("Select a batch to enroll into.");
            return;
        }
        if (form.feeMode === "custom" && (form.customAmount === "" || Number(form.customAmount) < 0)) {
            setError("Enter a valid custom fee amount.");
            return;
        }
        setSaving(true);
        try {
            await apiFetch("/admin/students", token, {
                method: "POST",
                body: JSON.stringify({
                    fullName: form.fullName.trim(),
                    email: form.email.trim(),
                    phone: form.phone.trim() || null,
                    state: form.state,
                    batchId: form.batchId,
                    admission,
                    referralCode: referralCode.trim() || null,
                    totalAmount: form.feeMode === "free" ? 0 : form.feeMode === "custom" ? Number(form.customAmount) : undefined,
                }),
            });
            notifications.show({
                title: "Student created",
                message: `${form.fullName} enrolled and invited by email to set their own password.`,
                color: "teal",
            });
            onCreated?.();
            onClose();
        } catch (err: any) {
            setError(err.message || "Failed to create student.");
        } finally {
            setSaving(false);
        }
    };

    const mail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    return (
        <Modal opened={opened} onClose={onClose} title="Admit a student" description="The student gets an email to set their own password." size="lg">
            <StepForm submitLabel="Admit and invite" saving={saving} error={error} onCancel={onClose} onSubmit={handleCreate} steps={[
                {
                    title: "Student", hint: "Who is joining, and how to reach them.",
                    check: () => !form.fullName.trim() ? "Enter the student's full name." : !mail.test(form.email.trim()) ? "Enter a valid email. The invitation goes there." : form.phone.trim() && form.phone.replace(/\D/g, "").length < 10 ? "Enter a 10-digit mobile number, or leave it empty." : !form.state ? "Select a state or UT." : null,
                    content: <>
                        <TextInput label="Full name" required value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} />
                        <TextInput label="Student email" required type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <TextInput label="Student mobile number" type="tel" value={form.phone} onChange={(v) => setForm({ ...form, phone: v })} />
                            <Select
                                label="State / UT"
                                required
                                placeholder="Select a state"
                                value={form.state || null}
                                onChange={(v) => setForm({ ...form, state: v || "" })}
                                data={STATE_OPTIONS}
                            />
                        </div>

                    </>,
                },
                {
                    title: "Batch and fee", hint: "Where they study and what the family pays.",
                    check: () => !form.batchId ? "Select a batch." : form.feeMode === "custom" && (form.customAmount === "" || Number(form.customAmount) < 0) ? "Enter the custom fee amount." : null,
                    content: <>
                        <Select
                            label="Batch"
                            required
                            placeholder={batchOptions.length ? "Select a batch" : "Loading batches..."}
                            value={form.batchId || null}
                            onChange={(v) => setForm({ ...form, batchId: v || "" })}
                            data={batchData}
                        />
                        {selectedBatch && selectedBatch.maxStudents !== null && selectedBatch.studentCount >= selectedBatch.maxStudents && (
                            <p className="text-xs" style={{ color: colors.warning }}>This batch is at capacity ({selectedBatch.studentCount}/{selectedBatch.maxStudents}) - enrolling will exceed it.</p>
                        )}

                        <div>
                            <p className="text-sm font-normal mb-1.5" style={{ color: c.textMuted }}>Fee</p>
                            <SegmentedControl
                                fullWidth
                                data={[
                                    { label: `Class fee${selectedBatch ? ` (₹${selectedBatch.fee})` : ""}`, value: "cohort" },
                                    { label: "Custom amount", value: "custom" },
                                    { label: "Fee-exempt", value: "free" },
                                ]}
                                value={form.feeMode}
                                onChange={(v) => setForm({ ...form, feeMode: v as FormState["feeMode"] })}
                            />
                        </div>
                        {form.feeMode === "custom" && (
                            <NumberInput label="Custom total amount (₹)" min={0} value={form.customAmount} onChange={(v) => setForm({ ...form, customAmount: v })} />
                        )}

                        <TextInput label="Referral code (optional)" description="From a student or teacher who referred them. Their reward is worked out for you." value={referralCode} onChange={setReferralCode} />
                    </>,
                },
                { title: "Admission details", hint: "Family, address and emergency contact. You can also add these later.", content: <AdmissionFields value={admission} onChange={setAdmission} /> },
                {
                    title: "Check", hint: "Look it over once. Choose a step on the list to change something.",
                    content: (
                        <dl className="divide-y divide-slate-200 rounded-xl border border-slate-200 text-sm dark:divide-slate-800 dark:border-slate-800">
                            {[["Name", form.fullName], ["Email", form.email], ["Mobile", form.phone], ["State", form.state], ["Batch", selectedBatch ? `${selectedBatch.name}${selectedBatch.sectionName ? ` - ${selectedBatch.sectionName}` : ""}` : ""], ["Fee", form.feeMode === "free" ? "No fee" : `₹${Number(form.feeMode === "custom" ? form.customAmount : selectedBatch?.fee ?? 0).toLocaleString("en-IN")}`], ["Referral code", referralCode], ["Date of birth", admission.dateOfBirth], ["Father", [admission.fatherName, admission.fatherPhone].filter(Boolean).join(", ")], ["Mother", [admission.motherName, admission.motherPhone].filter(Boolean).join(", ")]].map(([k, v]) => (
                                <div key={k} className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 px-4 py-2.5"><dt className="text-slate-500 dark:text-slate-400">{k}</dt><dd className="break-words font-medium text-[#11224E] dark:text-white">{v || <span className="font-normal text-slate-500 dark:text-slate-400">Not given</span>}</dd></div>
                            ))}
                        </dl>
                    ),
                },
            ]} />
        </Modal>
    );
}
