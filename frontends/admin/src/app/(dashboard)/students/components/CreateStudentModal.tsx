"use client";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { UserMultiple1 } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { apiFetch } from "@/lib/portal";
import { STATE_OPTIONS } from "@/lib/indianStates";
import { colors } from "@/theme/tokens";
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
}: {
    opened: boolean;
    onClose: () => void;
    token: string;
    onCreated?: () => void;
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
        if (opened) { setForm(EMPTY_FORM); setAdmission(EMPTY_ADMISSION); setReferralCode(""); setError(null); }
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

    return (
        <Modal opened={opened} onClose={onClose} size="680px" placement="drawer" noPadding>
            <div className="flex flex-col" style={{ height: "100%" }}>
                <div className="shrink-0 px-8 py-6" style={{ borderBottom: `1px solid ${c.border}` }}>
                    <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: colors.primary }}>
                            <UserMultiple1 size={20} className="text-white" />
                        </div>
                        <div>
                            <p className="font-extrabold text-lg" style={{ color: c.textPrimary }}>New admission</p>
                            <p className="text-sm" style={{ color: c.textMuted }}>The student gets an email to set their own password.</p>
                        </div>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-8 py-6">
                    <div className="flex flex-col gap-3">
                        <TextInput label="Full name" required value={form.fullName} onChange={(v) => setForm({ ...form, fullName: v })} />
                        <TextInput label="Student email" required type="email" value={form.email} onChange={(v) => setForm({ ...form, email: v })} />
                        <div className="grid grid-cols-2 gap-3">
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
                        <AdmissionFields value={admission} onChange={setAdmission} />

                        {error && <p className="text-sm" style={{ color: colors.danger }}>{error}</p>}
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 shrink-0 px-8 py-4" style={{ borderTop: `1px solid ${c.border}` }}>
                    <Button variant="outline" color="gray" onClick={onClose} disabled={saving}>Cancel</Button>
                    <Button color="primary" loading={saving} onClick={handleCreate}>Admit and invite</Button>
                </div>
            </div>
        </Modal>
    );
}
