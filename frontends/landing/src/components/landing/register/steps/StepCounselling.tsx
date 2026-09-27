"use client";
import { useEffect, useState } from "react";
import { ClockThree, ArrowRight, Wallet2 } from "@tailgrids/icons";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getApiBaseUrl } from "@/lib/siteContent";
import { loadRazorpayCheckout } from "../types";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_REGISTER_FORM } from "@/lib/pageConfig";

interface SessionType {
    id: string;
    name: string;
    durationMinutes: number;
    feeAmount: number;
}

export function StepCounselling({ registrationId, onDone }: { registrationId: string; onDone: () => void }) {
    const cfg = useLandingConfig("forms", "register", DEFAULT_REGISTER_FORM);
    const [sessionTypes, setSessionTypes] = useState<SessionType[]>([]);
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState<SessionType | null>(null);
    const [scheduledAt, setScheduledAt] = useState("");
    const [booking, setBooking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [booked, setBooked] = useState(false);

    useEffect(() => {
        const base = getApiBaseUrl();
        fetch(`${base}/public/counselling/session-types`)
            .then((r) => r.json())
            .then((data) => {
                if (data.success) setSessionTypes(data.sessionTypes);
            })
            .catch(() => {})
            .finally(() => setLoading(false));
    }, []);

    const book = async () => {
        if (!selected || !scheduledAt) {
            setError("Pick a session type and a date/time.");
            return;
        }
        setError(null);
        setBooking(true);
        try {
            const base = getApiBaseUrl();
            const res = await fetch(`${base}/public/registrations/${registrationId}/counselling-bookings`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ sessionTypeId: selected.id, scheduledAt: new Date(scheduledAt).toISOString() }),
            });
            const data = await res.json();
            if (!data.success) throw new Error(data.error || "Failed to book session.");

            if (selected.feeAmount > 0) {
                const orderRes = await fetch(`${base}/public/counselling-bookings/${data.booking.id}/pay/order`, { method: "POST" });
                const orderData = await orderRes.json();
                if (!orderData.success) throw new Error(orderData.error || "Failed to start payment.");
                await loadRazorpayCheckout();
                await new Promise<void>((resolve, reject) => {
                    const rz = new window.Razorpay({
                        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
                        amount: orderData.order.amount,
                        currency: orderData.order.currency,
                        order_id: orderData.order.id,
                        name: "SRCC Career Counselling",
                        handler: async (response: any) => {
                            try {
                                const verifyRes = await fetch(`${base}/public/counselling-bookings/${data.booking.id}/pay/verify`, {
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
            }
            setBooked(true);
        } catch (err: any) {
            setError(err.message || "Something went wrong.");
        } finally {
            setBooking(false);
        }
    };

    return (
        <Card padding="lg">
            <div className="border-b border-slate-100 pb-5 mb-6">
                <h2 className="text-2xl font-extrabold text-[#11224E]">{cfg.counsellingTitle}</h2>
                <p className="text-sm text-slate-500 mt-1">{cfg.counsellingSubtitle}</p>
            </div>

            {loading ? (
                <p className="text-sm text-slate-500">Loading session types...</p>
            ) : booked ? (
                <div className="rounded-xl border border-emerald-100 bg-emerald-50 px-5 py-4 text-sm text-slate-800 mb-5">
                    Session booked - our counsellor will reach out at the scheduled time.
                </div>
            ) : sessionTypes.length === 0 ? (
                <p className="text-sm text-slate-500 mb-5">No counselling sessions are available right now.</p>
            ) : (
                <div className="space-y-4 mb-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {sessionTypes.map((st) => (
                            <button
                                key={st.id}
                                type="button"
                                onClick={() => setSelected(st)}
                                className={`text-left rounded-xl border px-4 py-3.5 transition-colors ${
                                    selected?.id === st.id ? "border-[#F87B1B] bg-orange-50/60" : "border-slate-200 hover:border-[#11224E]/30"
                                }`}
                            >
                                <p className="text-sm font-semibold text-[#11224E]">{st.name}</p>
                                <p className="text-xs text-slate-500 mt-1 inline-flex items-center gap-1.5">
                                    <ClockThree className="w-3.5 h-3.5" /> {st.durationMinutes} min
                                    {st.feeAmount > 0 && (
                                        <span className="inline-flex items-center gap-1"><Wallet2 className="w-3.5 h-3.5" /> ₹{st.feeAmount}</span>
                                    )}
                                </p>
                            </button>
                        ))}
                    </div>
                    {selected && (
                        <div>
                            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">Preferred date &amp; time</label>
                            <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
                        </div>
                    )}
                </div>
            )}

            {error && <p className="text-sm text-red-600 font-medium mb-4">{error}</p>}

            <div className="flex items-center gap-3">
                {!booked && sessionTypes.length > 0 && (
                    <Button variant="secondary" size="lg" onClick={book} disabled={booking || !selected}>
                        {booking ? "Booking…" : "Book session"}
                    </Button>
                )}
                <Button variant={booked ? "primary" : "outline"} size="lg" icon={<ArrowRight />} iconPosition="right" onClick={onDone}>
                    {booked ? "Continue" : "Skip for now"}
                </Button>
            </div>
        </Card>
    );
}
