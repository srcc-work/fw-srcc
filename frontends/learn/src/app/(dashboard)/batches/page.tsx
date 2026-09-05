"use client";

import React, { useMemo, useState, useEffect } from "react";
import useSWR from "swr";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, apiFetch } from "@/lib/portal";
import { PageTransition } from "@/modules/student/components";
import {
    Alert,
    Button,
    Text,
    Group,
    Title,
    ThemeIcon,
    Stack,
    Loader,
    Center,
    Tabs,
    Select,
    SimpleGrid,
    ScrollArea,
} from "@mantine/core";
import {
    IconBooks,
    IconClockHour4,
    IconUserQuestion,
    IconPlus,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { useChat } from "@/hooks/useChat";
import { useStudent } from "@/modules/student/StudentContext";
import { TeacherProfileModal } from "@/components/TeacherProfileModal";
import { PageShell } from "@/components/PageShell";
import { ApiErrorState } from "@/components/ApiErrorState";
import { RequestModal } from "./components/RequestModal";
import { RequestCard } from "./components/RequestCard";
import { BatchCard } from "./components/BatchCard";
import { StudentRequest } from "./components/types";
import { BatchChangeRequestPanel, BatchChangeRequest } from "./components/BatchChangeRequestPanel";
import { PaymentSuccessModal } from "@/components/PaymentSuccessModal";
import { IconArrowsExchange } from "@tabler/icons-react";

const fetchBatches = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/batches", data.session.access_token);
    return res.batches || [];
};

const fetchPayments = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/payments", data.session.access_token);
    return res.payments || [];
};

const fetchRequests = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/requests", data.session.access_token);
    return res.requests || [];
};

const fetchBatchChangeRequests = async () => {
    const { data } = await supabase.getSession();
    if (!data.session) return [];
    const res = await apiFetch("/student/batch-change-requests", data.session.access_token);
    return res.requests || [];
};

export default function MyBatchesPage() {
    const {
        data: batches,
        error,
        isLoading,
    } = useSWR("/student/batches", fetchBatches);
    const { data: payments, mutate: mutatePayments } = useSWR("/student/payments", fetchPayments);
    const paymentsByBatch = new Map((payments || []).map((p: any) => [p.batchId, p]));
    const {
        data: requests,
        isLoading: requestsLoading,
        mutate: mutateRequests,
    } = useSWR<StudentRequest[]>("/student/requests", fetchRequests);
    const {
        data: changeRequests,
        mutate: mutateChangeRequests,
    } = useSWR<BatchChangeRequest[]>("/student/batch-change-requests", fetchBatchChangeRequests);
    const { session, trialStatus } = useStudent();
    const trialsExhausted = !!trialStatus && trialStatus.demoTrialsUsed >= trialStatus.demoTrialLimit;
    const router = useRouter();
    const searchParams = useSearchParams();
    // Deep-link from course-selection's "Book another Demo" button (shown while
    // locked but with trials remaining) — opens straight into the Requests tab
    // with the demo-request modal already up, instead of landing here and making
    // the student hunt for the button themselves.
    const requestDemoParam = searchParams.get("requestDemo") === "1";
    // Notification deep-links (e.g. a batch-change-request review) land here
    // as ?tab=<tab> — takes priority over the requestDemo default below.
    const tabParam = searchParams.get("tab");

    const { startDirectMessage } = useChat();
    const [startingDm, setStartingDm] = useState<string | null>(null);
    const [selectedTeacher, setSelectedTeacher] = useState<any | null>(null);
    const [payingId, setPayingId] = useState<string | null>(null);
    const [demoModalOpen, setDemoModalOpen] = useState(false);
    const [successModalOpened, setSuccessModalOpened] = useState(false);

    useEffect(() => {
        if (requestDemoParam) setDemoModalOpen(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);

    const subjectOptions = useMemo(
        () => Array.from(new Set((batches || []).map((b: any) => b.subject).filter(Boolean))) as string[],
        [batches],
    );
    const gradeOptions = useMemo(
        () => Array.from(new Set((batches || []).map((b: any) => b.grade).filter(Boolean))) as string[],
        [batches],
    );
    const filteredBatches = useMemo(
        () =>
            (batches || []).filter(
                (b: any) =>
                    (!subjectFilter || b.subject === subjectFilter) &&
                    (!gradeFilter || b.grade === gradeFilter),
            ),
        [batches, subjectFilter, gradeFilter],
    );

    // A paid bundle purchase auto-creates a draft batch immediately, but it
    // stays unapproved until an admin finalizes teacher/schedule assignment.
    const pendingApprovalBatches = useMemo(
        () => (batches || []).filter((b: any) => !b.isDemo && b.approved === false),
        [batches],
    );

    const handlePay = async (paymentId: string) => {
        if (!session?.access_token) return;
        setPayingId(paymentId);
        try {
            await apiFetch(`/student/payments/${paymentId}/pay`, session.access_token, { method: "POST" });
            setSuccessModalOpened(true);
            mutatePayments();
            mutateRequests();
        } catch (err: any) {
            notifications.show({ title: "Payment failed", message: err.message, color: "red" });
        } finally {
            setPayingId(null);
        }
    };

    const handleMessageTeacher = async (teacherId: string) => {
        setStartingDm(teacherId);
        try {
            const convId = await startDirectMessage(teacherId);
            if (convId) {
                router.push(`/chat`);
            }
        } finally {
            setStartingDm(null);
        }
    };

    return (
        <PageTransition>
            <PageShell
                title="Batches"
                icon={<IconBooks size={20} />}
            >
                <div className="w-full p-6">
                <Tabs defaultValue={tabParam || (requestDemoParam ? "requests" : "my-batches")} color="ocean">
                    <ScrollArea type="never" viewportProps={{ style: { overflowX: "auto", overflowY: "hidden" } }}>
                        <Tabs.List mb="lg" style={{ flexWrap: "nowrap", whiteSpace: "nowrap" }}>
                            <Tabs.Tab value="my-batches" leftSection={<IconBooks size={16} />}>My Batches</Tabs.Tab>
                            <Tabs.Tab value="requests" leftSection={<IconUserQuestion size={16} />}>Requests</Tabs.Tab>
                            <Tabs.Tab value="change-request" leftSection={<IconArrowsExchange size={16} />}>Batch Change Request</Tabs.Tab>
                        </Tabs.List>
                    </ScrollArea>

                    <Tabs.Panel value="my-batches">
                    {pendingApprovalBatches.length > 0 && (
                        <Alert
                            icon={<IconClockHour4 size={22} />}
                            color="yellow"
                            variant="light"
                            radius="md"
                            mb="lg"
                            title="Payment received - your batch is being finalized"
                        >
                            We've received your payment for{" "}
                            {pendingApprovalBatches.map((b: any) => b.subject).join(", ")}.
                            Our team is finalizing your teacher and schedule assignment,
                            and you'll be notified the moment it's ready to start.
                        </Alert>
                    )}
                    {error ? (
                        <ApiErrorState onRetry={() => mutatePayments()} />
                    ) : isLoading ? (
                        <Center py={80}>
                            <Loader size="lg" />
                        </Center>
                    ) : batches?.length === 0 ? (
                        <Center
                            py={80}
                            style={{
                                border: "2px dashed var(--mantine-color-default-border)",
                                borderRadius: "var(--mantine-radius-md)",
                            }}
                        >
                            <Stack align="center" gap="sm">
                                <ThemeIcon
                                    size={64}
                                    variant="light"
                                    color="gray"
                                    radius="xl"
                                >
                                    <IconBooks size={32} />
                                </ThemeIcon>
                                <Title order={3}>No batches yet</Title>
                                <Text c="dimmed" ta="center" maw={400} mb="sm">
                                    You are not currently enrolled in any active
                                    batches. Our team will add you to one shortly
                                    based on the subjects and schedule you shared
                                    when you booked your demo.
                                </Text>
                            </Stack>
                        </Center>
                    ) : null}

                    {!error && !isLoading && (batches?.length || 0) > 0 && (
                        <Group gap="sm" mb="lg" className="flex-col sm:flex-row">
                            <Select
                                placeholder="Subject: All"
                                data={subjectOptions}
                                value={subjectFilter}
                                onChange={setSubjectFilter}
                                clearable
                                size="sm"
                                className="w-full sm:w-[160px]"
                            />
                            <Select
                                placeholder="Grade: All"
                                data={gradeOptions}
                                value={gradeFilter}
                                onChange={setGradeFilter}
                                clearable
                                size="sm"
                                className="w-full sm:w-[160px]"
                            />
                        </Group>
                    )}

                    {!error && !isLoading && (batches?.length || 0) > 0 && filteredBatches.length === 0 && (
                        <Center py={60}>
                            <Text c="dimmed">No batches match these filters.</Text>
                        </Center>
                    )}

                    {!error && (
                    <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
                        {filteredBatches.map((batch: any) => {
                            const payment: any = paymentsByBatch.get(batch.id);
                            return (
                                <BatchCard
                                    key={batch.id}
                                    batch={batch}
                                    payment={payment}
                                    payingId={payingId}
                                    startingDm={startingDm}
                                    onPay={handlePay}
                                    onMessageTeacher={handleMessageTeacher}
                                    onSelectTeacher={setSelectedTeacher}
                                />
                            );
                        })}
                    </SimpleGrid>
                    )}

                    <TeacherProfileModal
                        userId={selectedTeacher?.id || ""}
                        opened={!!selectedTeacher}
                        onClose={() => setSelectedTeacher(null)}
                        token={session?.access_token || ""}
                    />
                    </Tabs.Panel>

                    <Tabs.Panel value="requests">
                        <Group justify="space-between" mb="lg" align="flex-start" className="flex-col sm:flex-row">
                            <div className="w-full sm:w-auto">
                                {trialsExhausted && (
                                    <Text size="sm" c="dimmed">
                                        You&apos;ve used all {trialStatus!.demoTrialLimit} free demo trials.
                                    </Text>
                                )}
                            </div>
                            <Button
                                leftSection={<IconPlus size={16} />}
                                color="ocean"
                                disabled={trialsExhausted}
                                onClick={() => setDemoModalOpen(true)}
                                className="w-full sm:w-auto mt-2 sm:mt-0"
                            >
                                Request Demo
                            </Button>
                        </Group>

                        {requestsLoading && (
                            <Center py={80}><Loader size="lg" /></Center>
                        )}

                        {!requestsLoading && (requests?.length || 0) === 0 && (
                            <Center
                                py={80}
                                style={{
                                    border: "2px dashed var(--mantine-color-default-border)",
                                    borderRadius: "var(--mantine-radius-md)",
                                }}
                            >
                                <Stack align="center" gap="sm">
                                    <ThemeIcon size={64} variant="light" color="gray" radius="xl">
                                        <IconUserQuestion size={32} />
                                    </ThemeIcon>
                                    <Title order={3}>No requests yet</Title>
                                    <Text c="dimmed" ta="center" maw={400} mb="sm">
                                        Request a demo to get started, or check back here once one is scheduled.
                                    </Text>
                                </Stack>
                            </Center>
                        )}

                        {!requestsLoading && (requests?.length || 0) > 0 && (
                            <Stack gap="lg">
                                {requests!.map((r) => (
                                    <RequestCard
                                        key={r.id}
                                        request={r}
                                        onPay={handlePay}
                                        payingId={payingId}
                                    />
                                ))}
                            </Stack>
                        )}
                    </Tabs.Panel>

                    <Tabs.Panel value="change-request">
                        <BatchChangeRequestPanel
                            currentBatches={(batches || []).map((b: any) => ({ id: b.id, name: b.name, subject: b.subject, grade: b.grade }))}
                            requests={changeRequests || []}
                            token={session?.access_token || ""}
                            onSubmitted={() => mutateChangeRequests()}
                        />
                    </Tabs.Panel>
                </Tabs>
                </div>

                <RequestModal
                    opened={demoModalOpen}
                    onClose={() => setDemoModalOpen(false)}
                    onCreated={() => {
                        setDemoModalOpen(false);
                        mutateRequests();
                    }}
                />
                <PaymentSuccessModal
                    opened={successModalOpened}
                    onClose={() => setSuccessModalOpened(false)}
                    message="You can now join this batch's classes."
                />
            </PageShell>
        </PageTransition>
    );
}
