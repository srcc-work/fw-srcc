"use client";
import { useEffect, useState } from "react";
import { Section, Container } from "@/components/ui/Container";
import { getApiBaseUrl } from "@/lib/siteContent";
import { StepRegister } from "./steps/StepRegister";
import { StepAdmission } from "./steps/StepAdmission";
import { StepCounselling } from "./steps/StepCounselling";
import { StepFee } from "./steps/StepFee";
import { StepCohort } from "./steps/StepCohort";
import { StepConfirmation } from "./steps/StepConfirmation";
import type { RegistrationState, WizardStep } from "./types";

const STORAGE_KEY = "srcc-registration-id";

const STEP_LABELS: { key: WizardStep; label: string }[] = [
    { key: "register", label: "Details" },
    { key: "admission", label: "Admission form" },
    { key: "counselling", label: "Counselling" },
    { key: "fee", label: "Fee" },
    { key: "cohort", label: "Class" },
    { key: "done", label: "Review" },
];

function stepFor({ status, hasAdmissionDetails }: RegistrationState): WizardStep {
    // Older applications may have paid before this form existed; ask them for it too.
    if (!hasAdmissionDetails && (status === "REGISTERED" || status === "REG_FEE_PAID")) return "admission";
    if (status === "REGISTERED") return "counselling";
    if (status === "REG_FEE_PAID") return "cohort";
    return "done";
}

export function RegisterWizard() {
    const [registration, setRegistration] = useState<RegistrationState | null>(null);
    const [step, setStep] = useState<WizardStep>("register");
    const [resuming, setResuming] = useState(true);

    useEffect(() => {
        const storedId = typeof window !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
        if (!storedId) {
            setResuming(false);
            return;
        }
        const base = getApiBaseUrl();
        fetch(`${base}/public/registrations/${storedId}`)
            .then((r) => r.json())
            .then((data) => {
                if (data.success) {
                    setRegistration(data.registration);
                    setStep(stepFor(data.registration));
                } else {
                    localStorage.removeItem(STORAGE_KEY);
                }
            })
            .catch(() => {})
            .finally(() => setResuming(false));
    }, []);

    const handleRegistered = (r: RegistrationState) => {
        setRegistration(r);
        localStorage.setItem(STORAGE_KEY, r.id);
        setStep(stepFor(r));
    };

    const refetch = async () => {
        if (!registration) return;
        const base = getApiBaseUrl();
        const res = await fetch(`${base}/public/registrations/${registration.id}`);
        const data = await res.json();
        if (data.success) setRegistration(data.registration);
        return data.registration as RegistrationState;
    };

    const stepIndex = STEP_LABELS.findIndex((s) => s.key === step);

    return (
        <Section tone="white" id="form">
            <Container className="max-w-3xl !px-0">
                <div className="flex items-center justify-between mb-6 px-1">
                    {STEP_LABELS.map((s, i) => (
                        <div key={s.key} className="flex items-center flex-1 last:flex-none">
                            <div className="flex flex-col items-center gap-1.5">
                                <div
                                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                                        i <= stepIndex ? "bg-[#F87B1B] text-white" : "bg-slate-100 text-slate-400"
                                    }`}
                                >
                                    {i + 1}
                                </div>
                                <span className={`text-[11px] font-semibold hidden sm:block ${i <= stepIndex ? "text-[#11224E]" : "text-slate-400"}`}>{s.label}</span>
                            </div>
                            {i < STEP_LABELS.length - 1 && (
                                <div className={`h-0.5 flex-1 mx-2 rounded ${i < stepIndex ? "bg-[#F87B1B]" : "bg-slate-100"}`} />
                            )}
                        </div>
                    ))}
                </div>

                {resuming ? (
                    <p className="text-sm text-slate-500 text-center py-10">Loading...</p>
                ) : step === "register" ? (
                    <StepRegister onRegistered={handleRegistered} />
                ) : !registration ? (
                    <p className="text-sm text-slate-500 text-center py-10">Something went wrong - refresh and try again.</p>
                ) : step === "admission" ? (
                    <StepAdmission registrationId={registration.id} onSaved={(r) => { setRegistration(r); setStep(stepFor(r)); }} />
                ) : step === "counselling" ? (
                    <StepCounselling registrationId={registration.id} onDone={() => setStep("fee")} />
                ) : step === "fee" ? (
                    <StepFee registration={registration} onPaid={async () => { await refetch(); setStep("cohort"); }} />
                ) : step === "cohort" ? (
                    <StepCohort registrationId={registration.id} onSelected={async () => { await refetch(); setStep("done"); }} />
                ) : (
                    <StepConfirmation registration={registration} />
                )}
            </Container>
        </Section>
    );
}
