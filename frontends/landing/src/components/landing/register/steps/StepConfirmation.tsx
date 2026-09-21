import { CheckCircle1, ClockThree, XmarkCircle2x } from "@tailgrids/icons";
import { Card } from "@/components/ui/Card";
import type { RegistrationState } from "../types";

export function StepConfirmation({ registration }: { registration: RegistrationState }) {
    if (registration.status === "APPROVED") {
        return (
            <Card padding="lg">
                <div className="flex flex-col items-center text-center gap-3 py-6">
                    <CheckCircle1 className="w-12 h-12 text-emerald-500" />
                    <h2 className="text-2xl font-extrabold text-[#11224E]">You're approved!</h2>
                    <p className="text-sm text-slate-500 max-w-sm">
                        Check your inbox at <strong>{registration.email}</strong> for an invite link to set your own password and access your portal.
                    </p>
                </div>
            </Card>
        );
    }

    if (registration.status === "REJECTED") {
        return (
            <Card padding="lg">
                <div className="flex flex-col items-center text-center gap-3 py-6">
                    <XmarkCircle2x className="w-12 h-12 text-rose-500" />
                    <h2 className="text-2xl font-extrabold text-[#11224E]">Application not approved</h2>
                    <p className="text-sm text-slate-500 max-w-sm">
                        {registration.reviewNote || "Your application wasn't approved this time. Contact us if you have questions."}
                    </p>
                </div>
            </Card>
        );
    }

    return (
        <Card padding="lg">
            <div className="flex flex-col items-center text-center gap-3 py-6">
                <ClockThree className="w-12 h-12 text-[#F87B1B]" />
                <h2 className="text-2xl font-extrabold text-[#11224E]">Awaiting admin approval</h2>
                <p className="text-sm text-slate-500 max-w-sm">
                    Thanks, {registration.fullName.split(" ")[0]} - your application is complete and under review.
                    We'll email <strong>{registration.email}</strong> an invite link once it's approved.
                </p>
            </div>
        </Card>
    );
}
