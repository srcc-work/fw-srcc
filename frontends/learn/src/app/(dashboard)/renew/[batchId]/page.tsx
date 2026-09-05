"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import useSWR from "swr";
import { Text, Title, Badge, Button, Group, Stack, Loader, Center, ThemeIcon, Divider } from "@mantine/core";
import { IconRefresh, IconArrowLeft, IconUserCheck, IconShieldCheck, IconChalkboard } from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PageTransition } from "@/modules/student/components";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { PaymentSuccessModal } from "@/components/PaymentSuccessModal";
import { CheckoutDetailsModal, CheckoutBundleStep, ConfirmedProfile } from "../../course-selection/components/CheckoutDetailsModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

// Renewal is deliberately a much smaller surface than course-selection: one
// bundle, one size, no cart, no bundle/size picker at all — the whole point
// is continuing exactly what the student already had, not shopping again.
// Everything here is display-only except the confirm-your-details step
// (CheckoutDetailsModal), which is genuinely reused as-is from the normal
// purchase flow, same Razorpay checkout UI/animation/notifications per spec.
export default function RenewBatchPage() {
    const params = useParams();
    const batchId = params.batchId as string;
    const router = useRouter();
    const { session } = useStudent();

    const [detailsModalOpened, setDetailsModalOpened] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [successModalOpened, setSuccessModalOpened] = useState(false);

    const { data, error, isLoading, mutate } = useSWR(
        session?.access_token ? [`/student/batches/${batchId}/renewal-eligibility`, session.access_token] : null,
        swrFetcher,
    );

    const loadRazorpayScript = (): Promise<boolean> => {
        return new Promise((resolve) => {
            if ((window as any).Razorpay) { resolve(true); return; }
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });
    };

    const handleConfirm = async (_timeSlots: Record<string, string>, profile: ConfirmedProfile) => {
        if (!session?.access_token) return;
        setSubmitting(true);
        try {
            const res = await apiFetch(`/student/batches/${batchId}/renew-checkout`, session.access_token, {
                method: "POST",
                body: JSON.stringify({ profile }),
            });
            if (!res.success) throw new Error(res.error || "Could not start renewal checkout");
            setDetailsModalOpened(false);

            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded || !(window as any).Razorpay) {
                throw new Error("Couldn't load the payment window. Check your connection and try again.");
            }

            const razorpay = new (window as any).Razorpay({
                key: res.keyId,
                amount: res.amount,
                currency: res.currency,
                name: "Flextudy",
                description: res.description,
                order_id: res.orderId,
                prefill: res.customer,
                theme: { color: "#0369A1" },
                handler: async (response: any) => {
                    try {
                        const verifyRes = await apiFetch("/student/batches/verify-renewal-payment", session.access_token, {
                            method: "POST",
                            body: JSON.stringify({
                                checkoutSessionId: res.checkoutSessionId,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_signature: response.razorpay_signature,
                            }),
                        });
                        if (!verifyRes.success) throw new Error(verifyRes.error || "Payment verification failed");
                        setSuccessModalOpened(true);
                        mutate();
                    } catch (err: any) {
                        notifications.show({ title: "Payment verification failed", message: err.message, color: "red" });
                    } finally {
                        setSubmitting(false);
                    }
                },
                modal: { ondismiss: () => setSubmitting(false) },
            });
            razorpay.on("payment.failed", (response: any) => {
                notifications.show({
                    title: "Payment failed",
                    message: response?.error?.description || "Your payment could not be completed.",
                    color: "red",
                });
                setSubmitting(false);
            });
            razorpay.open();
        } catch (err: any) {
            notifications.show({ title: "Couldn't start renewal", message: err.message, color: "red" });
            setSubmitting(false);
        }
    };

    if (error) {
        return (
            <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                <ApiErrorState onRetry={() => mutate()} />
            </div>
        );
    }

    const checkoutSteps: CheckoutBundleStep[] = data?.success
        ? [{
              bundleId: data.bundle.id,
              name: data.bundle.name,
              subjects: [data.batch.subject],
              grade: data.batch.grade,
              size: data.size,
              price: data.price,
          }]
        : [];

    return (
        <PageTransition>
            <PageShell
                title="Renew Batch"
                icon={<IconRefresh size={20} />}
                leftActions={
                    <Button
                        size="xs"
                        variant="light"
                        color="gray"
                        leftSection={<IconArrowLeft size={14} />}
                        onClick={() => router.push("/batches")}
                    >
                        Back to Batches
                    </Button>
                }
            >
                <div className="p-6 max-w-[560px] mx-auto w-full">
                    {isLoading && (
                        <Center py={80}><Loader color="blue" /></Center>
                    )}

                    {!isLoading && data && !data.success && (
                        <div className="rounded-2xl p-8 bg-[var(--surface-card)] border border-[var(--border)] text-center">
                            <Text c="dimmed" py="xl">{data.error || "This batch can't be renewed right now."}</Text>
                        </div>
                    )}

                    {!isLoading && data?.success && (
                        <div className="rounded-2xl overflow-hidden bg-[var(--surface-card)] border border-[var(--border)]">
                            <div className="p-6" style={{ background: "linear-gradient(135deg, var(--mantine-color-teal-7), var(--mantine-color-ocean-6))" }}>
                                <Group gap={8} mb={6}>
                                    <IconChalkboard size={18} color="white" />
                                    <Text size="xs" fw={700} c="white" tt="uppercase">Continuing your course</Text>
                                </Group>
                                <Title order={3} c="white">{data.batch.name}</Title>
                                <Group gap={6} mt={8}>
                                    <Badge variant="white" color="teal" size="sm">{data.batch.grade}</Badge>
                                    <Badge variant="white" color="ocean" size="sm">{data.batch.subject}</Badge>
                                    <Badge variant="white" color="grape" size="sm" tt="capitalize">{data.size}</Badge>
                                </Group>
                            </div>

                            <div className="p-6">
                                <Stack gap="md">
                                    <Group gap={10}>
                                        <ThemeIcon size={36} radius="xl" variant="light" color="ocean">
                                            <IconUserCheck size={18} />
                                        </ThemeIcon>
                                        <div>
                                            <Text size="sm" fw={600} className="text-[var(--text-primary)]">Same teacher</Text>
                                            <Text size="xs" c="dimmed">Continuing with {data.batch.teacherName}</Text>
                                        </div>
                                    </Group>
                                    <Group gap={10}>
                                        <ThemeIcon size={36} radius="xl" variant="light" color="teal">
                                            <IconShieldCheck size={18} />
                                        </ThemeIcon>
                                        <div>
                                            <Text size="sm" fw={600} className="text-[var(--text-primary)]">No new setup needed</Text>
                                            <Text size="xs" c="dimmed">Course, subject and batch size carry over exactly as before</Text>
                                        </div>
                                    </Group>

                                    <Divider />

                                    <Group justify="space-between">
                                        <Text fw={700} className="text-[var(--text-primary)]">Renewal price</Text>
                                        <Group align="baseline" gap={4}>
                                            <Text size="xl" fw={800} className="text-[var(--text-primary)]">₹{data.price}</Text>
                                            <Text size="xs" c="dimmed">/month</Text>
                                        </Group>
                                    </Group>

                                    <Button size="md" color="teal" fullWidth onClick={() => setDetailsModalOpened(true)}>
                                        Renew for ₹{data.price}/mo
                                    </Button>
                                    <Text size="xs" c="dimmed" ta="center">
                                        A secure Razorpay payment window will open — no need to leave this page.
                                        Your continued batch will start once an admin confirms the schedule.
                                    </Text>
                                </Stack>
                            </div>
                        </div>
                    )}
                </div>

                <CheckoutDetailsModal
                    opened={detailsModalOpened}
                    onClose={() => setDetailsModalOpened(false)}
                    steps={checkoutSteps}
                    token={session?.access_token || ""}
                    onConfirm={handleConfirm}
                    submitting={submitting}
                />

                <PaymentSuccessModal
                    opened={successModalOpened}
                    onClose={() => {
                        setSuccessModalOpened(false);
                        router.push("/batches");
                    }}
                    message="Your renewal was successful — an admin will confirm your continued batch shortly."
                />
            </PageShell>
        </PageTransition>
    );
}
