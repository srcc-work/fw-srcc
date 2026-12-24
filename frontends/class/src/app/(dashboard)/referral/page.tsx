"use client";

import { useScreen } from "@/hooks/useScreen";
import { Paged } from "@/components/ui/Pager";
import { useState } from "react";
import useSWR from "swr";
import { UserMultiple1 as IconReferral, Copy1 as Copy, Send1, Whatsapp } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { SubNavbar } from "@/components/SubNavbar";
import { ApiErrorState } from "@/components/ApiErrorState";
import { EmptyState } from "@/components/ui/EmptyState";
import { StatLine } from "@/components/ui/StatLine";
import { Chip, REFERRAL_STATUS_TONE } from "@/components/ui/Chip";
import { TextInput } from "@/components/ui/FormFields";
import { Modal as UiModal } from "@/components/ui/Modal";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useStudentAction } from "@/hooks/useStudentAction";
import { Button } from "@/components/ui/Button";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { inr } from "@/lib/format";
import { useStudent } from "@/modules/student/StudentContext";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Referral {
    id: string;
    referredName: string;
    referredEmail: string;
    status: "PENDING" | "ENROLLED" | "EXPIRED";
    rewardAmount: number;
    rewardStatus: "NONE" | "PENDING" | "EARNED" | "APPLIED";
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

    const [modalOpen, setModalOpen] = useScreen("invite", false);
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const confirm = useConfirm();
    const { run, busy } = useStudentAction();
    const withdraw = async (r: Referral) => {
        if (await confirm({ title: "Withdraw referral", message: `Remove ${r.referredName} from your referrals?`, confirmLabel: "Withdraw" }) && await run("DELETE", `/student/referrals/${r.id}`, undefined, "Referral withdrawn.")) mutate();
    };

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
            setName("");
            setEmail("");
            setPhone("");
            setModalOpen(false);
            mutate();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <PageShell>
            <SubNavbar />
            <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-6 p-4 sm:p-6">
                <section className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Your referral code</p>
                        <p className="mt-1 font-mono text-3xl font-bold tracking-[0.2em] text-[#11224E] dark:text-white">{referralCode || "..."}</p>
                        {!!data?.rewardAmount && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">Save {inr(data.rewardAmount)} on your fees for each friend who joins{data.requiresPayment ? " and pays their first fee" : ""}.</p>}
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" onClick={copyCode} disabled={!referralCode} leftSection={<Copy size={14} />}>
                            Copy code
                        </Button>
                        {referralCode && <a href={`https://wa.me/?text=${encodeURIComponent(`Join me at SRCC for commerce classes. Use my referral code ${referralCode} when you register.`)}`} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium dark:border-slate-700"><Whatsapp size={14} />Share on WhatsApp</a>}
                        <Button onClick={() => setModalOpen(true)} leftSection={<IconReferral size={14} />}>
                            Refer a friend
                        </Button>
                    </div>
                </section>

                <StatLine
                    items={[
                        { label: "Referred", value: stats.total },
                        { label: "Enrolled", value: stats.enrolled },
                        { label: "Pending", value: stats.pending },
                        { label: "Expired", value: expiredCount },
                    ]}
                />

                <section>
                    <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#11224E] dark:text-white">Pipeline</h2>
                    {error ? (
                        <ApiErrorState onRetry={() => mutate()} />
                    ) : isLoading ? (
                        <div className="flex justify-center py-8">
                            <span className="inline-block h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                        </div>
                    ) : referrals.length === 0 ? (
                        <EmptyState icon={<IconReferral size={26} />} title="No referrals yet" description="Share your code with friends to start tracking referrals." />
                    ) : (
                        <Paged rows={referrals} size={10}>{(referrals) => (
                        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {referrals.map((r) => (
                                <li key={r.id} className="grid gap-2 px-5 py-3.5 sm:grid-cols-[1fr_auto_5rem_6.5rem] sm:items-center sm:gap-4">
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{r.referredName}</p>
                                        <p className="truncate text-xs text-slate-500">{r.referredEmail}</p>
                                        {r.rewardStatus !== "NONE" && <p className="text-xs text-slate-600 dark:text-slate-300">{r.rewardStatus === "PENDING" ? `${inr(r.rewardAmount)} off after their first fee` : `${inr(r.rewardAmount)} taken off your fees`}</p>}
                                    </div>
                                    <div><Chip tone={REFERRAL_STATUS_TONE[r.status]}>{r.status}</Chip></div>
                                    <p className="text-xs tabular-nums text-slate-500 sm:text-right">
                                        {new Date(r.createdAt).toLocaleDateString([], { day: "2-digit", month: "short" })}
                                    </p>
                                    <div className="sm:text-right">
                                        {r.status === "PENDING" && r.rewardStatus === "NONE" && <Button size="xs" variant="outline" color="gray" disabled={busy} onClick={() => withdraw(r)}>Withdraw</Button>}
                                    </div>
                                </li>
                            ))}
                        </ul>
                        )}</Paged>
                    )}
                </section>
            </div>

            <UiModal opened={modalOpen} onClose={() => setModalOpen(false)} title="Refer a friend">
                <div className="flex flex-col gap-4">
                    <TextInput label="Their name" value={name} onChange={setName} required />
                    <TextInput label="Their email" type="email" value={email} onChange={setEmail} required />
                    <TextInput label="Their phone (optional)" type="tel" value={phone} onChange={setPhone} />
                    <div className="screen-actions">
                        <Button loading={submitting} onClick={submitReferral} leftSection={<Send1 size={14} />}>Add referral</Button>
                    </div>
                </div>
            </UiModal>
        </PageShell>
    );
}
