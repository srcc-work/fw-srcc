"use client";
import { useState } from "react";
import { UserMultiple1 } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { TextInput, NumberInput, Select, TagsInput } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { STATE_OPTIONS } from "@/lib/indianStates";

// Same subject list the public apply-to-teach form (landing/apply/ApplyForm.tsx)
// offers - locked academic structure per CLAUDE.md (Achiever/Pace, Commerce).
const SUBJECT_OPTIONS = ["Accounts", "Business Studies", "Economics", "Applied Maths"];

interface CreateTeacherApplicationModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    onCreated: () => void;
}

// Admin-side equivalent of the public "Apply to teach" form - for onboarding
// a phone/email lead who called/emailed in, instead of having them use the
// public page themselves. Posts to POST /admin/teacher-applications, which
// skips the public captcha/rate-limit (this is an authenticated admin
// action) but drops the application into the exact same PENDING review queue
// as a public submission - reviewed/approved the same way afterward.
export function CreateTeacherApplicationModal({ opened, onClose, token, onCreated }: CreateTeacherApplicationModalProps) {
    const notifications = useNotifications();
    const [fullName, setFullName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [state, setState] = useState<string | null>(null);
    const [qualification, setQualification] = useState("");
    const [yearsExperience, setYearsExperience] = useState<number | "">("");
    const [subjects, setSubjects] = useState<string[]>([]);
    const [preferredMode, setPreferredMode] = useState<string | null>(null);
    const [availability, setAvailability] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const canSubmit = fullName.trim().length > 0 && email.trim().length > 0 && qualification.trim().length > 0;

    const reset = () => {
        setFullName(""); setEmail(""); setPhone(""); setState(null); setQualification("");
        setYearsExperience(""); setSubjects([]); setPreferredMode(null); setAvailability("");
    };

    const handleSubmit = async () => {
        if (!canSubmit) return;
        setSubmitting(true);
        try {
            const res = await apiFetch("/admin/teacher-applications", token, {
                method: "POST",
                body: JSON.stringify({
                    fullName: fullName.trim(),
                    email: email.trim(),
                    phone: phone.trim() || null,
                    state,
                    qualification: qualification.trim(),
                    yearsExperience: yearsExperience === "" ? null : yearsExperience,
                    subjects,
                    preferredMode,
                    availability: availability.trim() || null,
                }),
            });
            if (!res.success) throw new Error(res.error || "Failed to create application");
            notifications.show({
                title: "Application added",
                message: `${fullName.trim()} was added to the review queue.`,
                color: "teal",
            });
            reset();
            onCreated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title="Create Teacher Application" size="lg" placement="drawer">
            <div className="flex flex-col gap-4">
                <div className="flex items-start gap-2 rounded-lg p-3 text-xs font-medium text-slate-500 bg-slate-50 border border-slate-200">
                    <UserMultiple1 size={16} className="shrink-0 mt-0.5" style={{ color: colors.primary }} />
                    Fills the same fields as the public &quot;Apply to teach&quot; form, for a lead who called or emailed in.
                    Goes into the review queue below - approve it the same way as any other application.
                </div>

                <TextInput label="Full name" required value={fullName} onChange={setFullName} placeholder="Candidate's full name" />
                <div className="grid grid-cols-2 gap-3">
                    <TextInput label="Email" required type="email" value={email} onChange={setEmail} placeholder="candidate@example.com" />
                    <TextInput label="Phone" type="tel" value={phone} onChange={setPhone} placeholder="98765 43210" />
                </div>
                <Select label="State / UT" placeholder="Select a state (optional)" clearable value={state} onChange={setState} data={STATE_OPTIONS} />
                <div className="grid grid-cols-2 gap-3">
                    <TextInput label="Highest qualification" required value={qualification} onChange={setQualification} placeholder="M.Com, B.Ed" />
                    <NumberInput label="Years of experience" min={0} value={yearsExperience} onChange={setYearsExperience} />
                </div>

                <TagsInput
                    label="Subjects"
                    placeholder={SUBJECT_OPTIONS.join(", ")}
                    value={subjects}
                    onChange={setSubjects}
                />

                <div className="grid grid-cols-2 gap-3">
                    <Select
                        label="Preferred mode"
                        placeholder="Select a mode"
                        clearable
                        value={preferredMode}
                        onChange={setPreferredMode}
                        data={[
                            { label: "Online", value: "ONLINE" },
                            { label: "In-person", value: "OFFLINE" },
                            { label: "Hybrid", value: "HYBRID" },
                        ]}
                    />
                    <TextInput label="Availability" value={availability} onChange={setAvailability} placeholder="Weekday evenings, weekends" />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                    <Button variant="outline" color="gray" onClick={onClose} disabled={submitting}>Cancel</Button>
                    <Button color="primary" loading={submitting} disabled={!canSubmit} onClick={handleSubmit}>
                        Create application
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
