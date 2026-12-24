"use client";

import { Paged } from "@/components/ui/Pager";
import useSWR from "swr";
import { CertificateBadge1 as IconCertificate, Download1 as ArrowDownToBracket, Share1 } from "@tailgrids/icons";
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

/** A certificate is a register entry - date column, title/batch, actions -
 * not a poster card. */
function CertificateRow({ c }: { c: Certificate }) {
    const notifications = useNotifications();

    const copyShareLink = async () => {
        if (!c.verifyUrl) return;
        try {
            await navigator.clipboard.writeText(c.verifyUrl);
            notifications.show({ color: "teal", message: "Verification link copied." });
        } catch {
            notifications.show({ color: "red", message: "Could not copy the link." });
        }
    };

    const issued = new Date(c.issuedAt);
    return (
        <li className="grid gap-3 px-5 py-4 md:grid-cols-[7rem_1fr_auto] md:items-center">
            <div>
                <p className="text-2xl font-bold leading-none tabular-nums text-[#11224E] dark:text-white">{issued.getDate()}</p>
                <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {issued.toLocaleDateString([], { month: "short", year: "numeric" })}
                </p>
            </div>
            <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <IconCertificate size={16} className="shrink-0 text-[#F87B1B]" />
                    <span className="truncate">{c.title}</span>
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                    {[c.batchName, TRIGGER_LABEL[c.trigger] || c.trigger].filter(Boolean).join(" · ")}
                </p>
                {c.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{c.description}</p>}
            </div>
            <div className="flex items-center gap-4 md:justify-end">
                {c.verifyUrl && (
                    <button type="button" onClick={copyShareLink} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#11224E] dark:hover:text-white">
                        <Share1 size={14} /> Verify link
                    </button>
                )}
                {c.fileUrl && (
                    <a href={c.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F87B1B] hover:text-[#E06A0F]">
                        <ArrowDownToBracket size={14} /> Download
                    </a>
                )}
            </div>
        </li>
    );
}

export default function CertificatesPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/certificates", token] : null, swrFetcher);
    const certificates: Certificate[] = data?.certificates || [];

    return (
        <PageShell>
            <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6">
                {error ? (
                    <ApiErrorState onRetry={() => mutate()} />
                ) : isLoading ? (
                    <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" /></div>
                ) : certificates.length === 0 ? (
                    <EmptyState icon={<IconCertificate size={26} />} title="No certificates yet" description="Certificates appear here once earned - complete a batch or hit an attendance/score milestone." />
                ) : (
                    <Paged rows={certificates} size={10}>{(certificates) => (
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                        {certificates.map((c) => <CertificateRow key={c.id} c={c} />)}
                    </ul>
                    )}</Paged>
                )}
            </div>
        </PageShell>
    );
}
