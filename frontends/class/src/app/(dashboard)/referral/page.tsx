"use client";

import { useState } from "react";
import useSWR from "swr";
import { UserMultiple1 as IconReferral, Copy1 as Copy, Send1 } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatCard } from "@/components/ui/StatCard";
import { Chip, REFERRAL_STATUS_TONE } from "@/components/ui/Chip";
import { TextInput } from "@/components/ui/FormFields";
import { Modal as UiModal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Referral {
    id: string;
    referredName: string;
    referredEmail: string;
    status: "PENDING" | "ENROLLED" | "EXPIRED";
    createdAt: string;
    enrolledAt: string | null;
}

export default function ReferralPage() {
    const { session } = useStudent();
    const token = session?.access_token || "";
    const notifications = useNotifications();
    const { data, isLoading, mutate, error } = useSWR(token ? ["/student/referrals", token] : null, swrFetcher);

    const referralCode: string = data?.referralCode || "";
    const referrals: Referral[] = data?.referrals || [];
    const stats = data?.stats || { total: 0, pending: 0, enrolled: 0 };
    const expiredCount = referrals.filter((r) => r.status === "EXPIRED").length;

    const [modalOpen, setModalOpen] = useState(false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const copyCode = () => {
        navigator.clipboard.writeText(referralCode);
        notifications.show({ title: "Copied", message: "Referral code copied to clipboard.", color: "teal" });
    };

    const submitReferral = async () => {
        if (!name.trim() || !email.trim()) {
            notifications.show({ title: "Missing info", message: "Name and email are required.", color: "red" });
            return;
        }
        setSubmitting(true);
        try {
            const res = await apiFetch("/student/referrals", token, {
                method: "POST",
                body: JSON.stringify({ referredName: name.trim(), referredEmail: email.trim(), referredPhone: phone.trim() || null }),
            });
            if (!res.success) throw new Error(res.error || "Failed to add referral");
            notifications.show({ title: "Referral added", message: `${name} added to your pipeline.`, color: "teal" });
            setName(""); setEmail(""); setPhone(""); setModalOpen(false);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <PageShell>
            <SubNavbar actions={<Button size="sm" onClick={() => setModalOpen(true)} leftSection={<IconReferral size={14} />}>Refer a Friend</Button>} />
            <div className="p-6 w-full flex flex-col gap-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-8 flex flex-col gap-6">
                        <p className="font-semibold text-sm text-slate-900 dark:text-white">Your referral pipeline</p>
                        {error ? (
                            <ApiErrorState onRetry={() => mutate()} />
                        ) : isLoading ? (
                            <div className="flex justify-center py-8"><span className="w-6 h-6 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" /></div>
                        ) : referrals.length === 0 ? (
                            <EmptyState icon={<IconReferral size={26} />} title="No referrals yet" description="Share your code with friends to start tracking referrals." />
                        ) : (
                            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                                <table className="w-full text-sm">
                                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 uppercase">
                                        <tr>
                                            <th className="text-left px-4 py-2.5 font-semibold">Name</th>
                                            <th className="text-left px-4 py-2.5 font-semibold">Email</th>
                                            <th className="text-left px-4 py-2.5 font-semibold">Status</th>
                                            <th className="text-left px-4 py-2.5 font-semibold">Referred On</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {referrals.map((r) => (
                                            <tr key={r.id}>
                                                <td className="px-4 py-2.5 text-slate-800 dark:text-slate-200">{r.referredName}</td>
                                                <td className="px-4 py-2.5 text-slate-500">{r.referredEmail}</td>
                                                <td className="px-4 py-2.5"><Chip tone={REFERRAL_STATUS_TONE[r.status]}>{r.status}</Chip></td>
                                                <td className="px-4 py-2.5 text-slate-500">{new Date(r.createdAt).toLocaleDateString([], { day: "2-digit", month: "short" })}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>

                    <div className="lg:col-span-4 flex flex-col gap-4">
                        <div className="rounded-2xl p-5 bg-[#11224E] text-white flex flex-col gap-3">
                            <p className="text-xs font-semibold uppercase tracking-wide text-white/60">Your referral code</p>
                            <p className="text-2xl font-extrabold tracking-widest">{referralCode || "—"}</p>
                            <Button variant="outline" size="sm" onClick={copyCode} className="!bg-transparent !text-white !border-white/30 hover:!bg-white/10 hover:!text-white self-start" leftSection={<Copy size={14} />}>Copy Code</Button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <StatCard label="Total" value={stats.total} icon={<IconReferral size={18} />} />
                            <StatCard label="Enrolled" value={stats.enrolled} icon={<IconReferral size={18} />} />
                            <StatCard label="Pending" value={stats.pending} icon={<IconReferral size={18} />} />
                            <StatCard label="Expired" value={expiredCount} icon={<IconReferral size={18} />} />
                        </div>
                    </div>
                </div>
            </div>

            <UiModal opened={modalOpen} onClose={() => setModalOpen(false)} title="Refer a Friend">
                <div className="flex flex-col gap-3">
                    <TextInput label="Their name" value={name} onChange={setName} required />
                    <TextInput label="Their email" type="email" value={email} onChange={setEmail} required />
                    <TextInput label="Their phone (optional)" value={phone} onChange={setPhone} />
                    <div className="flex justify-end mt-1">
                        <Button loading={submitting} onClick={submitReferral} leftSection={<Send1 size={14} />}>Add Referral</Button>
                    </div>
                </div>
            </UiModal>
        </PageShell>
    );
}
