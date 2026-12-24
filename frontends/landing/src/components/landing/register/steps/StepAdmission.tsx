"use client";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { getApiBaseUrl } from "@/lib/siteContent";
import type { RegistrationState } from "../types";

const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
interface FieldDef { key: string; label: string; type?: string; required?: boolean; wide?: boolean; autoComplete?: string; options?: { value: string; label: string }[] }
interface Session { id: string; name: string; isCurrent: boolean }

const parent = (who: "father" | "mother", label: string): FieldDef[] => [
    { key: `${who}Name`, label: `${label}'s name` }, { key: `${who}Phone`, label: `${label}'s mobile number`, type: "tel" },
    { key: `${who}Email`, label: `${label}'s email`, type: "email" }, { key: `${who}Occupation`, label: `${label}'s occupation` },
];

/** Admission details, collected once the applicant exists. Nothing typed here is
 * stored in the browser or sent back by the public API. */
export function StepAdmission({ registrationId, onSaved }: { registrationId: string; onSaved: (r: RegistrationState) => void }) {
    const [values, setValues] = useState<Record<string, string>>({});
    const [sessions, setSessions] = useState<Session[]>([]);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetch(`${getApiBaseUrl()}/public/academic-sessions`).then((r) => r.json()).then((d) => {
            if (!d.success) return;
            setSessions(d.sessions);
            const current = d.sessions.find((s: Session) => s.isCurrent);
            if (current) setValues((v) => ({ academicSessionId: current.id, ...v }));
        }).catch(() => {});
    }, []);

    const groups: { title: string; hint?: string; fields: FieldDef[] }[] = [
        { title: "Student", fields: [
            { key: "dateOfBirth", label: "Date of birth", type: "date", required: true, autoComplete: "bday" },
            { key: "bloodGroup", label: "Blood group", options: BLOOD_GROUPS.map((g) => ({ value: g, label: g })) },
            ...(sessions.length ? [{ key: "academicSessionId", label: "Session", options: sessions.map((s) => ({ value: s.id, label: s.name })) }] : []),
            { key: "courseName", label: "Course or stream" }, { key: "schoolName", label: "School or college" },
            { key: "address", label: "Address", required: true, wide: true, autoComplete: "street-address" },
            { key: "city", label: "City", autoComplete: "address-level2" }, { key: "pincode", label: "PIN code", autoComplete: "postal-code" },
        ] },
        { title: "Parents", hint: "Enter the name and number of at least one parent.", fields: [...parent("father", "Father"), ...parent("mother", "Mother")] },
        { title: "Emergency contact and referral", fields: [
            { key: "emergencyContactName", label: "Emergency contact name" }, { key: "emergencyContactPhone", label: "Emergency contact number", type: "tel" },
            { key: "referredByName", label: "Referred by" }, { key: "referralCode", label: "Referral code" },
        ] },
    ];

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setSaving(true);
        try {
            const res = await fetch(`${getApiBaseUrl()}/public/registrations/${registrationId}/admission`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || "Could not save your details.");
            onSaved(data.registration);
        } catch (err: any) {
            setError(err.message || "Something went wrong. Please try again.");
        } finally { setSaving(false); }
    };

    return (
        <Card padding="lg">
            <div className="mb-6 border-b border-slate-200 pb-5"><h2 className="text-2xl font-extrabold text-[#11224E]">Admission form</h2><p className="mt-1 text-sm text-slate-600">Only our admissions team can see these details.</p></div>
            <form onSubmit={submit} className="space-y-8">
                {groups.map((g) => (
                    <fieldset key={g.title}>
                        <legend className="text-base font-bold text-[#11224E]">{g.title}</legend>
                        {g.hint && <p className="mt-1 text-sm text-slate-600">{g.hint}</p>}
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            {g.fields.map((f) => {
                                const props = { id: `adm-${f.key}`, value: values[f.key] ?? "", required: f.required, onChange: (e: { target: { value: string } }) => setValues((v) => ({ ...v, [f.key]: e.target.value })) };
                                return (
                                    <div key={f.key} className={f.wide ? "sm:col-span-2" : undefined}>
                                        <label htmlFor={props.id} className="mb-1.5 block text-sm font-medium text-slate-700">{f.label}{f.required && <span className="text-red-600"> *</span>}</label>
                                        {f.options ? <select {...props} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-[#11224E]"><option value="">Choose</option>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                                            : <Input {...props} type={f.type ?? "text"} autoComplete={f.autoComplete} />}
                                    </div>
                                );
                            })}
                        </div>
                    </fieldset>
                ))}
                {error && <p role="alert" className="text-sm font-medium text-red-600">{error}</p>}
                <Button type="submit" size="lg" icon={<ArrowRight />} iconPosition="right" className="w-full" disabled={saving}>{saving ? "Saving..." : "Save and continue"}</Button>
            </form>
        </Card>
    );
}
