"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Center, Stack, Text, Title, Loader, Button, ThemeIcon } from "@mantine/core";
import { IconCircleCheck, IconCircleX } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PageTransition } from "@/modules/student/components";
import { trackPixelEvent } from "@/lib/pixel";

type Phase = "verifying" | "success" | "failed";

// Razorpay's Payment Link redirects the browser HERE after the student finishes
// (or abandons) the hosted checkout page, with razorpay_* query params describing
// the outcome. This page's only job is: verify that outcome server-side (the
// signature check + actual enrollment happens in verifyCheckoutPayment, never
// trusted client-side), then either send the student on to their new schedule or
// let them know it failed and go back to the cart.
export default function PaymentCallbackPage() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { session, refreshData } = useStudent();
    const [phase, setPhase] = useState<Phase>("verifying");
    const [errorMessage, setErrorMessage] = useState("");
    const [firstBundleName, setFirstBundleName] = useState("");

    useEffect(() => {
        if (!session?.access_token) return;

        const paymentId = searchParams.get("razorpay_payment_id");
        const paymentLinkId = searchParams.get("razorpay_payment_link_id");
        const referenceId = searchParams.get("razorpay_payment_link_reference_id");
        const linkStatus = searchParams.get("razorpay_payment_link_status");
        const signature = searchParams.get("razorpay_signature");

        if (!paymentId || !paymentLinkId || !referenceId || !linkStatus || !signature) {
            setPhase("failed");
            setErrorMessage("This doesn't look like a valid payment redirect - some information is missing.");
            return;
        }

        (async () => {
            try {
                const res = await apiFetch("/student/course-selection/verify-payment", session.access_token, {
                    method: "POST",
                    body: JSON.stringify({
                        checkoutSessionId: referenceId,
                        razorpay_payment_id: paymentId,
                        razorpay_payment_link_id: paymentLinkId,
                        razorpay_payment_link_reference_id: referenceId,
                        razorpay_payment_link_status: linkStatus,
                        razorpay_signature: signature,
                    }),
                });

                if (!res.success || !res.results || res.results.length === 0) {
                    setPhase("failed");
                    setErrorMessage(res.error || "Payment could not be confirmed.");
                    return;
                }

                setFirstBundleName(res.results[0].bundleName || "");
                setPhase("success");
                // Only fire once per real payment — a retried/duplicate callback
                // hitting the "already fulfilled" branch server-side would
                // otherwise double-count the same purchase.
                if (!res.alreadyProcessed) {
                    trackPixelEvent("Purchase", {
                        value: res.results.reduce((sum: number, r: any) => sum + (r.amount || 0), 0),
                        currency: "INR",
                        content_ids: res.results.map((r: any) => r.batchId),
                        content_type: "product",
                    });
                }
                await refreshData();

                setTimeout(() => {
                    router.push(`/schedule?batchId=${res.results[0].batchId}`);
                }, 2200);
            } catch (err: any) {
                setPhase("failed");
                setErrorMessage(err.message || "Something went wrong confirming your payment.");
            }
        })();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [session?.access_token]);

    return (
        <PageTransition>
            <Center py={100}>
                <Stack align="center" gap="md" style={{ maxWidth: 420 }}>
                    {phase === "verifying" && (
                        <>
                            <Loader size="lg" color="ocean" />
                            <Title order={3} ta="center" className="text-[var(--text-primary)]">
                                Confirming your payment...
                            </Title>
                            <Text size="sm" c="dimmed" ta="center">
                                Please don't close this tab - this only takes a moment.
                            </Text>
                        </>
                    )}
                    {phase === "success" && (
                        <>
                            <ThemeIcon size={64} radius="xl" color="teal" variant="light">
                                <IconCircleCheck size={36} />
                            </ThemeIcon>
                            <Title order={3} ta="center" className="text-[var(--text-primary)]">
                                Payment successful!
                            </Title>
                            <Text size="sm" c="dimmed" ta="center">
                                {firstBundleName ? `You're enrolled in "${firstBundleName}"` : "You're enrolled"} - pending
                                admin approval. Taking you to your schedule...
                            </Text>
                            <Loader size="sm" color="teal" />
                        </>
                    )}
                    {phase === "failed" && (
                        <>
                            <ThemeIcon size={64} radius="xl" color="red" variant="light">
                                <IconCircleX size={36} />
                            </ThemeIcon>
                            <Title order={3} ta="center" className="text-[var(--text-primary)]">
                                Payment not completed
                            </Title>
                            <Text size="sm" c="dimmed" ta="center">
                                {errorMessage}
                            </Text>
                            <Button color="ocean" onClick={() => router.push("/course-selection")}>
                                Back to Course Selection
                            </Button>
                        </>
                    )}
                </Stack>
            </Center>
        </PageTransition>
    );
}
