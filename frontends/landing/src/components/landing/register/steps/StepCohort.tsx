"use client";
import { useEffect, useState } from "react";
import { Book4, ArrowRight } from "@tailgrids/icons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { getApiBaseUrl } from "@/lib/siteContent";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_REGISTER_FORM } from "@/lib/pageConfig";

interface Cohort {
    id: string;
    name: string;
    grade: string;
    subjects: string[];
    fee: number;
    description: string | null;
}

export function StepCohort({ registrationId, onSelected }: { registrationId: string; onSelected: () => void }) {
    const cfg = useLandingConfig("forms", "register", DEFAULT_REGISTER_FORM);
    const [cohorts, setCohorts] = useState<Cohort[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const base = getApiBaseUrl();
        fetch(`${base}/public/cohorts`)
            .then((r) => r.json())
            .then((data) => {
                if (data.success) setCohorts(data.cohorts);
            })
            .catch(() => {})
            .finally(() => setLoading(false));
    }, []);

    const submit = async () => {
        if (!selectedId) {
            setError("Choose a class to continue.");
            return;
        }
        setError(null);
        setSubmitting(true);
        try {
            const base = getApiBaseUrl();
            const res = await fetch(`${base}/public/registrations/${registrationId}/select-cohort`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ cohortId: selectedId }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || "Could not save your class.");
            onSelected();
        } catch (err: any) {
            setError(err.message || "Something went wrong.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Card padding="lg">
            <div className="border-b border-slate-100 pb-5 mb-6">
                <h2 className="text-2xl font-extrabold text-[#11224E]">{cfg.cohortTitle}</h2>
                <p className="text-sm text-slate-500 mt-1">{cfg.cohortSubtitle}</p>
            </div>

            {loading ? (
                <p className="text-sm text-slate-500 mb-5">Loading classes...</p>
            ) : cohorts.length === 0 ? (
                <p className="text-sm text-slate-500 mb-5">No classes are open for admission right now.</p>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                    {cohorts.map((c) => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => setSelectedId(c.id)}
                            className={`text-left rounded-xl border px-4 py-4 transition-colors ${
                                selectedId === c.id ? "border-[#11224E] ring-1 ring-[#11224E]" : "border-slate-200 hover:border-[#11224E]/30"
                            }`}
                        >
                            <p className="text-sm font-bold text-[#11224E] inline-flex items-center gap-1.5"><Book4 className="w-4 h-4" /> {c.name}</p>
                            <p className="text-xs text-slate-500 mt-1.5">{c.subjects.join(", ")}</p>
                            {c.description && <p className="text-xs text-slate-400 mt-1 line-clamp-2">{c.description}</p>}
                            <p className="text-sm font-extrabold text-[#11224E] mt-2.5">₹{c.fee.toLocaleString("en-IN")}<span className="text-xs font-normal text-slate-400">/mo</span></p>
                        </button>
                    ))}
                </div>
            )}

            {error && <p className="text-sm text-red-600 font-medium mb-4">{error}</p>}

            <Button size="lg" icon={<ArrowRight />} iconPosition="right" className="w-full" onClick={submit} disabled={submitting || cohorts.length === 0}>
                {submitting ? "Submitting…" : "Send application"}
            </Button>
        </Card>
    );
}
