"use client";
import { useState } from "react";
import { CollectPayment } from "./CollectPayment";
import { ReceiptPrint, type Receipt } from "@/components/ReceiptPrint";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { NumberInput } from "@/components/ui/FormFields";
import { Chip, FEE_INSTALLMENT_STATUS_TONE, FEE_PLAN_STATUS_TONE } from "@/components/ui/Chip";
import { useConfirm } from "@/components/ui/ConfirmProvider";
import { useNotifications } from "@/lib/toast";
import { apiFetch } from "@/lib/portal";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";

export interface FeeInstallmentRow {
    id: string;
    installmentNumber: number;
    amount: number;
    dueDate: string;
    status: "PENDING" | "DUE" | "PAID" | "OVERDUE" | "BLOCKED";
    paidAt: string | null;
}

export interface FeePlanRow {
    id: string;
    batchId: string;
    totalAmount: number;
    planType: "FULL" | "EMI" | null;
    installmentCount: number;
    status: "ACTIVE" | "COMPLETED" | "CANCELLED";
    overrideUntil: string | null;
    createdAt: string;
    batch: { name: string };
    student: { id: string; name: string; email: string };
    installments: FeeInstallmentRow[];
}

interface FeePlanDetailModalProps {
    opened: boolean;
    onClose: () => void;
    token: string;
    plan: FeePlanRow;
    onUpdated: () => void;
}

export function FeePlanDetailModal({ opened, onClose, token, plan, onUpdated }: FeePlanDetailModalProps) {
    const notifications = useNotifications();
    const confirm = useConfirm();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const [overrideDays, setOverrideDays] = useState<number | "">(7);
    const [granting, setGranting] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [receipt, setReceipt] = useState<Receipt | null>(null);
    const nextDue = plan.installments.filter((i) => i.status !== "PAID").sort((a, b) => a.installmentNumber - b.installmentNumber)[0];

    const activeOverride = plan.overrideUntil && new Date(plan.overrideUntil).getTime() > Date.now();

    const handleGrantOverride = async () => {
        if (overrideDays === "" || Number(overrideDays) <= 0) return;
        setGranting(true);
        try {
            const res = await apiFetch(`/admin/fee-plans/${plan.id}/override`, token, {
                method: "POST",
                body: JSON.stringify({ days: Number(overrideDays) }),
            });
            if (!res.success) throw new Error(res.error || "Failed to grant override");
            notifications.show({ title: "Override granted", message: `Access restored for ${overrideDays} day(s).`, color: "teal" });
            onUpdated();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setGranting(false);
        }
    };

    const handleCancel = async () => {
        if (!(await confirm({ title: "Cancel fee plan", message: `Cancel this fee plan for ${plan.student.name}? This cannot be undone.`, confirmLabel: "Cancel plan" }))) return;
        setCancelling(true);
        try {
            const res = await apiFetch(`/admin/fee-plans/${plan.id}/cancel`, token, { method: "POST" });
            if (!res.success) throw new Error(res.error || "Failed to cancel fee plan");
            notifications.show({ title: "Fee plan cancelled", message: "The student has been notified.", color: "teal" });
            onUpdated();
            onClose();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setCancelling(false);
        }
    };

    return (
        <Modal opened={opened} onClose={onClose} title={`Fee plan: ${plan.student.name}`} size="lg" placement="drawer">
            <div className="flex flex-col gap-5">
                <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <p className="text-xs font-medium" style={{ color: c.textMuted }}>Batch</p>
                        <p className="font-semibold" style={{ color: c.textPrimary }}>{plan.batch.name}</p>
                    </div>
                    <div>
                        <p className="text-xs font-medium" style={{ color: c.textMuted }}>Student</p>
                        <p className="font-semibold" style={{ color: c.textPrimary }}>{plan.student.name}</p>
                        <p className="text-xs" style={{ color: c.textMuted }}>{plan.student.email}</p>
                    </div>
                    <div>
                        <p className="text-xs font-medium" style={{ color: c.textMuted }}>Total amount</p>
                        <p className="font-semibold" style={{ color: c.textPrimary }}>₹{plan.totalAmount.toLocaleString("en-IN")}</p>
                    </div>
                    <div>
                        <p className="text-xs font-medium" style={{ color: c.textMuted }}>Plan type</p>
                        <p className="font-semibold" style={{ color: c.textPrimary }}>{plan.planType ?? "Not chosen yet"}</p>
                    </div>
                    <div>
                        <p className="text-xs font-medium mb-1" style={{ color: c.textMuted }}>Status</p>
                        <Chip tone={FEE_PLAN_STATUS_TONE[plan.status] ?? "neutral"}>{plan.status}</Chip>
                    </div>
                    {activeOverride && (
                        <div>
                            <p className="text-xs font-medium" style={{ color: c.textMuted }}>Override active until</p>
                            <p className="font-semibold" style={{ color: c.textPrimary }}>{new Date(plan.overrideUntil!).toLocaleString()}</p>
                        </div>
                    )}
                </div>

                <div>
                    <p className="text-sm font-semibold mb-2" style={{ color: c.textPrimary }}>Installments</p>
                    {plan.installments.length === 0 ? (
                        <p className="text-xs" style={{ color: c.textMuted }}>Student hasn&apos;t chosen a plan type yet - no installments generated.</p>
                    ) : (
                        <div className="rounded-lg overflow-hidden" style={{ border: `1px solid ${c.border}` }}>
                            <table className="w-full text-sm">
                                <thead>
                                    <tr style={{ backgroundColor: c.surface }}>
                                        <th className="text-left px-3 py-2 font-medium text-xs" style={{ color: c.textMuted }}>#</th>
                                        <th className="text-left px-3 py-2 font-medium text-xs" style={{ color: c.textMuted }}>Amount</th>
                                        <th className="text-left px-3 py-2 font-medium text-xs" style={{ color: c.textMuted }}>Due</th>
                                        <th className="text-left px-3 py-2 font-medium text-xs" style={{ color: c.textMuted }}>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {plan.installments
                                        .slice()
                                        .sort((a, b) => a.installmentNumber - b.installmentNumber)
                                        .map((i) => (
                                            <tr key={i.id} style={{ borderTop: `1px solid ${c.border}` }}>
                                                <td className="px-3 py-2">{i.installmentNumber}</td>
                                                <td className="px-3 py-2">₹{i.amount.toLocaleString("en-IN")}</td>
                                                <td className="px-3 py-2">{new Date(i.dueDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td>
                                                <td className="px-3 py-2">{(() => { const st = i.status !== "PAID" && plan.status === "CANCELLED" ? "CANCELLED" : i.status; return <Chip tone={FEE_INSTALLMENT_STATUS_TONE[st] ?? "neutral"}>{st}</Chip>; })()}</td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {plan.status === "ACTIVE" && nextDue && <CollectPayment key={nextDue.id} installment={nextDue} onCollected={(r) => { setReceipt(r); onUpdated(); }} />}
                {receipt && <ReceiptPrint receipt={receipt} onDone={() => setReceipt(null)} />}

                {plan.status === "ACTIVE" && (
                    <div className="flex flex-col gap-3 pt-2" style={{ borderTop: `1px solid ${c.border}` }}>
                        <div className="flex items-end gap-2">
                            <NumberInput
                                label="Grant access override"
                                description="Temporarily unblocks this batch for the student regardless of installment status"
                                min={1}
                                value={overrideDays}
                                onChange={setOverrideDays}
                                className="w-[220px]"
                            />
                            <Button variant="outline" color="primary" loading={granting} onClick={handleGrantOverride}>
                                Grant {overrideDays || ""} day{overrideDays === 1 ? "" : "s"}
                            </Button>
                        </div>

                        <div className="flex items-center justify-between">
                            <p className="text-xs" style={{ color: c.textMuted }}>Cancelling stops all future enforcement - existing paid installments are untouched.</p>
                            <Button variant="outline" color="red" loading={cancelling} onClick={handleCancel}>
                                Cancel fee plan
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
