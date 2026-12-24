"use client";
import { Paged } from "@/components/ui/Pager";
import { CertificateBadge1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { EmptyState } from "@/components/ui/EmptyState";
import { useTeacherData } from "@/hooks/useTeacherApi";
import { fmtDate } from "@/lib/format";

interface Certificate { id: string; title: string; description: string | null; issuedAt: string; fileUrl: string | null; verifyUrl: string | null }

export default function CertificatesPage() {
    const { data, isLoading } = useTeacherData<{ certificates: Certificate[] }>("/teacher/certificates");
    const link = "text-sm font-semibold text-[#11224E] underline dark:text-white";
    return (
        <PageShell title="Certificates" icon={<CertificateBadge1 size={20} />}>
            <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6">
                {isLoading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Loading...</p>
                    : !data?.certificates?.length ? <EmptyState icon={<CertificateBadge1 size={26} />} title="No certificates yet" description="Certificates the office gives you appear here." />
                    : (
                        <Paged rows={data.certificates} size={10}>{(shown) => (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {shown.map((c) => (
                                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                                    <div><p className="font-semibold">{c.title}</p><p className="text-sm text-slate-500">{[fmtDate(c.issuedAt), c.description].filter(Boolean).join(", ")}</p></div>
                                    <div className="flex gap-4">{c.verifyUrl && <a className={link} href={c.verifyUrl} target="_blank" rel="noreferrer">Verification page</a>}{c.fileUrl && <a className={link} href={c.fileUrl} target="_blank" rel="noreferrer">Download</a>}</div>
                                </li>
                            ))}
                        </ul>
                        )}</Paged>
                    )}
            </div>
        </PageShell>
    );
}
