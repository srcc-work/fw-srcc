import { CheckCircle1, Close2, CertificateBadge1 } from "@tailgrids/icons";

export interface VerifyResult {
    valid: boolean;
    title?: string;
    batchName?: string | null;
    issuedAt?: string;
    holderName?: string;
}

export function VerifyResultCard({ result }: { result: VerifyResult }) {
    if (!result.valid) {
        return (
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
                <div className="mx-auto w-14 h-14 rounded-full flex items-center justify-center bg-red-600">
                    <Close2 size={26} className="text-white" />
                </div>
                <h1 className="mt-5 text-lg font-bold text-slate-900">Certificate not found</h1>
                <p className="mt-2 text-sm text-slate-500">
                    This verification code doesn&apos;t match any issued certificate. Double-check the link or code and try again.
                </p>
            </div>
        );
    }

    return (
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <div className="mx-auto w-14 h-14 rounded-full flex items-center justify-center bg-[#11224E]">
                <CheckCircle1 size={26} className="text-white" />
            </div>
            <h1 className="mt-5 text-lg font-bold text-slate-900">Certificate verified</h1>
            <p className="mt-1.5 text-sm text-slate-500">This is a genuine certificate issued by SRCC.</p>

            <div className="mt-6 rounded-xl border border-slate-200 p-5 text-left flex flex-col gap-3">
                <div className="flex items-center gap-2">
                    <CertificateBadge1 size={18} className="text-[#F87B1B] shrink-0" />
                    <span className="text-sm font-semibold text-slate-900">{result.title}</span>
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
                    <dt className="text-slate-500">Awarded to</dt>
                    <dd className="text-slate-900 font-medium">{result.holderName}</dd>
                    {result.batchName && (
                        <>
                            <dt className="text-slate-500">Batch</dt>
                            <dd className="text-slate-900 font-medium">{result.batchName}</dd>
                        </>
                    )}
                    <dt className="text-slate-500">Issued on</dt>
                    <dd className="text-slate-900 font-medium">
                        {result.issuedAt ? new Date(result.issuedAt).toLocaleDateString(undefined, { day: "2-digit", month: "long", year: "numeric" }) : "-"}
                    </dd>
                </dl>
            </div>
        </div>
    );
}
