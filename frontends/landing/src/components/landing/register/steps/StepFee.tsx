"use client";
import { useState } from "react";
import { Wallet2 } from "@tailgrids/icons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { getApiBaseUrl } from "@/lib/siteContent";
import { loadRazorpayCheckout } from "../types";
import type { RegistrationState } from "../types";

export function StepFee({ registration, onPaid }: { registration: RegistrationState; onPaid: () => void }) {
    const [paying, setPaying] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const pay = async () => {
        setError(null);
        setPaying(true);
        try {
            const base = getApiBaseUrl();
            const orderRes = await fetch(`${base}/public/registrations/${registration.id}/registration-fee/order`, { method: "POST" });
            const orderData = await orderRes.json();
            if (!orderData.success) throw new Error(orderData.error || "Failed to start payment.");
            await loadRazorpayCheckout();
            await new Promise<void>((resolve, reject) => {
                const rz = new window.Razorpay({
                    key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
                    amount: orderData.order.amount,
                    currency: orderData.order.currency,
                    order_id: orderData.order.id,
                    name: "SRCC Registration Fee",
                    prefill: { name: registration.fullName, email: registration.email, contact: registration.phone || undefined },
                    handler: async (response: any) => {
                        try {
                            const verifyRes = await fetch(`${base}/public/registrations/${registration.id}/registration-fee/verify`, {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify(response),
                            });
                            const verifyData = await verifyRes.json();
                            if (!verifyData.success) throw new Error(verifyData.error || "Payment verification failed.");
                            resolve();
                        } catch (err) {
                            reject(err);
                        }
                    },
                    modal: { ondismiss: () => reject(new Error("Payment cancelled.")) },
                });
                rz.open();
            });
            onPaid();
        } catch (err: any) {
            setError(err.message || "Something went wrong.");
        } finally {
            setPaying(false);
        }
    };

    return (
        <Card padding="lg">
            <div className="border-b border-slate-100 pb-5 mb-6">
                <h2 className="text-2xl font-extrabold text-[#11224E]">Registration fee</h2>
                <p className="text-sm text-slate-500 mt-1">A one-time fee to confirm your application, separate from batch fees.</p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 px-5 py-4 mb-6">
                <span className="text-sm text-slate-600 inline-flex items-center gap-2"><Wallet2 className="w-4 h-4" /> Registration fee</span>
                <span className="text-xl font-extrabold text-[#11224E]">₹{registration.registrationFeeAmount.toLocaleString("en-IN")}</span>
            </div>

            {error && <p className="text-sm text-rose-600 font-medium mb-4">{error}</p>}

            <Button size="lg" className="w-full" onClick={pay} disabled={paying}>
                {paying ? "Processing…" : `Pay ₹${registration.registrationFeeAmount.toLocaleString("en-IN")}`}
            </Button>
        </Card>
    );
}
