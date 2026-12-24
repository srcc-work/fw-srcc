"use client";
import { Select, TextInput, Textarea } from "@/components/ui/FormFields";
import { useAdminData } from "@/hooks/useAdminApi";
import { BLOOD_GROUPS, type AdmissionForm } from "@/lib/admission";

const Heading = ({ children }: { children: string }) => <p className="pt-3 text-sm font-bold" style={{ color: "var(--text-primary)" }}>{children}</p>;

/** The admission form body, shared by "new student" and the student profile editor. */
export function AdmissionFields({ value, onChange }: { value: AdmissionForm; onChange: (next: AdmissionForm) => void }) {
    const { data } = useAdminData("/admin/academic-sessions");
    const sessions = (data?.sessions ?? []).map((s: any) => ({ value: s.id, label: s.isCurrent ? `${s.name} (current)` : s.name }));
    const set = (k: keyof AdmissionForm) => (v: string | null) => onChange({ ...value, [k]: v ?? "" });
    const text = (k: keyof AdmissionForm, label: string, type = "text") => <TextInput label={label} type={type} value={value[k]} onChange={set(k)} />;
    return (
        <div className="flex flex-col gap-3">
            <Heading>Student</Heading>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {text("dateOfBirth", "Date of birth", "date")}
                <Select label="Blood group" placeholder="Not known" clearable value={value.bloodGroup || null} onChange={set("bloodGroup")} data={BLOOD_GROUPS} />
                <Select label="Academic session" placeholder={sessions.length ? "Current session" : "No sessions added yet"} clearable value={value.academicSessionId || null} onChange={set("academicSessionId")} data={sessions} />
                {text("courseName", "Course or stream")}
                {text("schoolName", "School or college")}
                {text("referredByName", "Referred by")}
            </div>
            <Textarea label="Address" minRows={2} value={value.address} onChange={set("address")} />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{text("city", "City")}{text("pincode", "PIN code")}</div>
            <Heading>Father</Heading>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{text("fatherName", "Name")}{text("fatherPhone", "Mobile number", "tel")}{text("fatherEmail", "Email", "email")}{text("fatherOccupation", "Occupation")}</div>
            <Heading>Mother</Heading>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{text("motherName", "Name")}{text("motherPhone", "Mobile number", "tel")}{text("motherEmail", "Email", "email")}{text("motherOccupation", "Occupation")}</div>
            <Heading>Emergency contact</Heading>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{text("emergencyContactName", "Name")}{text("emergencyContactPhone", "Mobile number", "tel")}</div>
        </div>
    );
}
