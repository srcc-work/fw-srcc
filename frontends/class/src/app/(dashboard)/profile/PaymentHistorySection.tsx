"use client";
import useSWR from "swr";
import { apiFetch } from "@/lib/portal";
import { ApiErrorState } from "@/components/ApiErrorState";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PaymentRow {
    id: string;
    amount: number;
    status: "pending" | "paid" | "failed" | "refunded";
    batchName: string;
    subject: string;
    grade: string;
    razorpayPaymentId: string | null;
    createdAt: string;
    paidAt: string | null;
}

const STATUS_HEX: Record<PaymentRow["status"], string> = {
    paid: "#11224E",
    pending: "#CA8A04",
    failed: "#DC2626",
    refunded: "#64748B",
};

function Badge({ children, hex }: { children: React.ReactNode; hex: string }) {
    return (
        <span
            className="text-xs font-medium rounded-full px-2.5 py-1 inline-block text-white"
            style={{ backgroundColor: hex }}
        >
            {children}
        </span>
    );
}

export function PaymentHistorySection({ token }: { token?: string }) {
    const { mutate, error, data, isLoading } = useSWR(token ? ["/student/payments/history", token] : null, swrFetcher);
    const payments: PaymentRow[] = data?.payments || [];
    const totalPaid = payments.filter((p) => p.status === "paid").reduce((s, p) => s + p.amount, 0);
    const totalPending = payments.filter((p) => p.status === "pending").reduce((s, p) => s + p.amount, 0);

    if (error) {
        return (
            <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                <ApiErrorState onRetry={() => mutate()} />
            </div>
        );
    }

    return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Payment History</h3>
            <p className="text-sm text-slate-500 mb-6">Every payment recorded against your enrollments, newest first.</p>

            {isLoading && (
                <div className="flex justify-center items-center py-10">
                    <span className="w-5 h-5 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                </div>
            )}

            {!isLoading && payments.length === 0 && (
                <p className="text-sm text-slate-500 text-center py-10">
                    No payments yet - enroll in a course from Course Selection to see it here.
                </p>
            )}

            {!isLoading && payments.length > 0 && (
                <div className="grid grid-cols-2 gap-3 mb-6">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Total Paid</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">₹{totalPaid.toLocaleString()}</p>
                    </div>
                    <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Pending</p>
                        <p className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">₹{totalPending.toLocaleString()}</p>
                    </div>
                </div>
            )}

            {!isLoading && payments.length > 0 && (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-sm">
                        <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800">
                                <th className="text-left font-semibold text-xs uppercase text-slate-500 py-2 px-2">Course</th>
                                <th className="text-left font-semibold text-xs uppercase text-slate-500 py-2 px-2">Amount</th>
                                <th className="text-left font-semibold text-xs uppercase text-slate-500 py-2 px-2">Status</th>
                                <th className="text-left font-semibold text-xs uppercase text-slate-500 py-2 px-2">Date</th>
                                <th className="text-left font-semibold text-xs uppercase text-slate-500 py-2 px-2">Reference</th>
                            </tr>
                        </thead>
                        <tbody>
                            {payments.map((p) => (
                                <tr key={p.id} className="border-b border-slate-100 dark:border-slate-800/60">
                                    <td className="py-2.5 px-2">
                                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                            {p.subject} {p.grade && `- ${p.grade}`}
                                        </p>
                                        <p className="text-xs text-slate-500">{p.batchName}</p>
                                    </td>
                                    <td className="py-2.5 px-2">
                                        <p className="text-sm font-bold text-slate-900 dark:text-white">₹{p.amount}</p>
                                    </td>
                                    <td className="py-2.5 px-2">
                                        <Badge hex={STATUS_HEX[p.status]}>{p.status}</Badge>
                                    </td>
                                    <td className="py-2.5 px-2">
                                        <p className="text-sm text-slate-700 dark:text-slate-300">
                                            {new Date(p.paidAt || p.createdAt).toLocaleDateString(undefined, {
                                                year: "numeric",
                                                month: "short",
                                                day: "numeric",
                                            })}
                                        </p>
                                    </td>
                                    <td className="py-2.5 px-2">
                                        <p className="text-xs text-slate-500" style={{ fontFamily: "monospace" }}>
                                            {p.razorpayPaymentId || "-"}
                                        </p>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
