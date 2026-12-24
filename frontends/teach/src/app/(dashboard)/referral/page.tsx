"use client";
import { Paged } from "@/components/ui/Pager";
import { useState } from "react";
import { UserMultiple1, Whatsapp } from "@tailgrids/icons";
import { PageShell } from "@/components/PageShell";
import { Button } from "@/components/ui/Button";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { Chip } from "@/components/ui/Chip";
import { TextInput } from "@/components/ui/FormFields";
import { useTeacherAction, useTeacherData } from "@/hooks/useTeacherApi";
import { fmtDate, inr } from "@/lib/format";

const REWARD: Record<string, string> = { PENDING: "Added after their first fee payment", EARNED: "In your next salary", APPLIED: "Added to your salary" };

export default function ReferralPage() {
    const { data, isLoading, mutate } = useTeacherData("/teacher/referrals");
    const { run, busy } = useTeacherAction();
    const [f, setF] = useState({ referredName: "", referredEmail: "", referredPhone: "" });
    const confirm = useConfirm();
    const withdraw = async (r: any) => {
        if (await confirm({ title: "Withdraw referral", message: `Remove ${r.referredName} from your referrals?`, confirmLabel: "Withdraw" }) && await run("DELETE", `/teacher/referrals/${r.id}`, undefined, "Referral withdrawn.")) mutate();
    };
    const referrals: any[] = data?.referrals ?? [];
    const add = async (e: React.FormEvent) => {
        e.preventDefault();
        if (await run("POST", "/teacher/referrals", f, "Referral added.")) { setF({ referredName: "", referredEmail: "", referredPhone: "" }); mutate(); }
    };
    return (
        <PageShell title="Refer a Student" icon={<UserMultiple1 size={20} />}>
            <div className="mx-auto grid w-full max-w-[1280px] items-start gap-6 p-4 sm:p-6 lg:grid-cols-[340px_1fr]">
                <div className="flex flex-col gap-5">
                    <section className="rounded-xl bg-[#11224E] p-5 text-white">
                        <p className="text-sm">Your referral code</p>
                        <p className="mt-1 font-mono text-3xl font-bold tracking-widest">{data?.referralCode ?? "..."}</p>
                        {!!data?.rewardAmount && <p className="mt-3 text-sm">You get {inr(data.rewardAmount)} in your salary for each student who joins{data.requiresPayment ? " and pays their first fee" : ""}.</p>}
                        {data?.referralCode && <a href={`https://wa.me/?text=${encodeURIComponent(`Join SRCC for commerce classes. Use my referral code ${data.referralCode} when you register.`)}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-[#11224E]"><Whatsapp size={16} />Share on WhatsApp</a>}
                    </section>
                    <form onSubmit={add} className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                        <h2 className="font-semibold">Add a student</h2>
                        <TextInput label="Name" required value={f.referredName} onChange={(referredName) => setF({ ...f, referredName })} /><TextInput label="Email" required type="email" value={f.referredEmail} onChange={(referredEmail) => setF({ ...f, referredEmail })} /><TextInput label="Mobile number (optional)" type="tel" value={f.referredPhone} onChange={(referredPhone) => setF({ ...f, referredPhone })} />
                        <Button type="submit" loading={busy} disabled={!f.referredName.trim() || !f.referredEmail.trim()}>Add referral</Button>
                    </form>
                </div>
                <section>
                    <h2 className="mb-3 font-semibold">Your referrals</h2>
                    {isLoading ? <p className="text-sm text-slate-500">Loading...</p> : referrals.length === 0 ? <p className="text-sm text-slate-500">Students you refer appear here, with their admission status and your bonus.</p> : (
                        <Paged rows={referrals} size={10}>{(referrals) => (
                        <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
                            {referrals.map((r) => (
                                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5"><div className="min-w-0 flex-1"><p className="font-semibold">{r.referredName}</p><p className="text-sm text-slate-600 dark:text-slate-300">Added {fmtDate(r.createdAt)}</p></div>
                                    {REWARD[r.rewardStatus] && <p className="text-right text-sm"><strong>{inr(r.rewardAmount)}</strong><br />{REWARD[r.rewardStatus]}</p>}
                                    <Chip tone={r.status === "ENROLLED" ? "success" : r.status === "PENDING" ? "warning" : "neutral"}>{r.status === "ENROLLED" ? "Joined" : r.status === "PENDING" ? "Not joined yet" : "Closed"}</Chip>
                                    {r.status === "PENDING" && r.rewardStatus === "NONE" && <Button size="sm" variant="outline" color="gray" disabled={busy} onClick={() => withdraw(r)}>Withdraw</Button>}</li>
                            ))}
                        </ul>
                        )}</Paged>
                    )}
                </section>
            </div>
        </PageShell>
    );
}
