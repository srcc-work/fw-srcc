"use client";

import useSWR from "swr";
import { CertificateBadge1 as IconCertificate, Calendar, Download1 as ArrowDownToBracket, Share1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { useNotifications } from "@/lib/toast";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Certificate {
    id: string;
    title: string;
    description: string | null;
    batchName: string | null;
    trigger: string;
    issuedAt: string;
    fileUrl: string | null;
    verifyUrl: string | null;
}

const TRIGGER_LABEL: Record<string, string> = {
    MANUAL: "Awarded",
    BATCH_COMPLETION: "Batch Completion",
    ATTENDANCE_THRESHOLD: "Attendance Milestone",
    SCORE_THRESHOLD: "Score Milestone",
};

function CertificateCard({ c }: { c: Certificate }) {
    const notifications = useNotifications();

    const copyShareLink = async () => {
        if (!c.verifyUrl) return;
        try {
            await navigator.clipboard.writeText(c.verifyUrl);
            notifications.show({ color: "teal", message: "Verification link copied." });
        } catch {
            notifications.show({ color: "red", message: "Couldn't copy the link." });
        }
    };

    return (
        <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="h-36 flex flex-col items-center justify-center gap-2 bg-[#11224E] px-4 text-center">
                <IconCertificate size={36} className="text-[#F87B1B]" />
                <p className="font-bold text-white text-base leading-snug">{c.title}</p>
            </div>
            <div className="p-4">
                {c.batchName && <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{c.batchName}</p>}
                {c.description && <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{c.description}</p>}
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <Calendar size={13} />
                        {new Date(c.issuedAt).toLocaleDateString([], { day: "2-digit", month: "short", year: "numeric" })}
                    </div>
                    <div className="flex items-center gap-3">
                        {c.verifyUrl && (
                            <button type="button" onClick={copyShareLink} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#11224E] dark:hover:text-sky-400">
                                <Share1 size={14} /> Verify link
                            </button>
                        )}
                        {c.fileUrl ? (
                            <a href={c.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#11224E] dark:text-sky-400">
                                <ArrowDownToBracket size={14} /> Download
                            </a>
                        ) : (
                            <span className="text-xs font-medium text-slate-400">{TRIGGER_LABEL[c.trigger] || c.trigger}</span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function CertificatesPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/certificates", token] : null, swrFetcher);
    const certificates: Certificate[] = data?.certificates || [];

    return (
        <PageShell>
            <div className="p-6 w-full">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                ) : certificates.length === 0 ? (
                    <EmptyState icon={<IconCertificate size={26} />} title="No certificates yet" description="Certificates appear here once earned - complete a batch or hit an attendance/score milestone." />
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                        {certificates.map((c) => <CertificateCard key={c.id} c={c} />)}
                    </div>
                )}
            </div>
        </PageShell>
    );
}
