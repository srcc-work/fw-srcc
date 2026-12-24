"use client";
import useSWR from "swr";
import { fmtDate } from "@/lib/format";
import { apiFetch } from "@/lib/portal";

export function AdmissionDetails({ token }: { token?: string }) {
    const { data, isLoading } = useSWR(token ? ["/student/admission", token] : null, ([url, t]: [string, string]) => apiFetch(url, t));
    const p = data?.profile;
    if (isLoading) return <p className="text-sm text-slate-500">Loading...</p>;
    if (!p) return <p className="text-sm text-slate-600 dark:text-slate-300">Your admission form has not been added yet. Please ask the office.</p>;
    const join = (...v: any[]) => v.filter(Boolean).join(", ");
    const rows = [["Student number", p.admissionNumber], ["Session", p.sessionName], ["Course", p.courseName], ["Date of birth", p.dateOfBirth && fmtDate(p.dateOfBirth)], ["Blood group", p.bloodGroup], ["School", p.schoolName],
        ["Address", join(p.address, p.city, p.pincode)], ["Father", join(p.fatherName, p.fatherPhone, p.fatherOccupation)], ["Mother", join(p.motherName, p.motherPhone, p.motherOccupation)], ["Emergency contact", join(p.emergencyContactName, p.emergencyContactPhone)]];
    return (
        <>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{rows.map(([k, v]) => <div key={k}><dt className="text-xs font-semibold text-slate-600 dark:text-slate-400">{k}</dt><dd className="mt-0.5 text-sm">{v || "Not added"}</dd></div>)}</dl>
            <p className="mt-4 text-xs text-slate-600 dark:text-slate-400">To correct anything here, ask the office.</p>
        </>
    );
}
