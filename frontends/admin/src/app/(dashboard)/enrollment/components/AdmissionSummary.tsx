import type { AdmissionForm } from "@/lib/admission";
import { fmtDate } from "@/lib/format";

/** Read-only view of what the applicant filled in on the public admission form. */
export function AdmissionSummary({ details }: { details?: Partial<Record<keyof AdmissionForm, string | null>> | null }) {
    if (!details) return <p className="text-sm text-[var(--text-muted)]">The applicant has not filled in the admission form.</p>;
    const join = (...v: (string | null | undefined)[]) => v.filter(Boolean).join(", ");
    const rows = [
        ["Date of birth", details.dateOfBirth ? fmtDate(details.dateOfBirth) : ""], ["Blood group", details.bloodGroup], ["Course", details.courseName], ["School", details.schoolName],
        ["Address", join(details.address, details.city, details.pincode)], ["Referred by", details.referredByName],
        ["Father", join(details.fatherName, details.fatherPhone, details.fatherEmail, details.fatherOccupation)],
        ["Mother", join(details.motherName, details.motherPhone, details.motherEmail, details.motherOccupation)],
        ["Emergency contact", join(details.emergencyContactName, details.emergencyContactPhone)],
    ].filter(([, v]) => v);
    return (
        <dl className="grid grid-cols-1 gap-2.5 text-sm sm:grid-cols-2">
            {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-[var(--text-muted)]">{k}</dt><dd>{v}</dd></div>)}
        </dl>
    );
}
