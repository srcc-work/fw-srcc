"use client";

import React, { useMemo, useState } from "react";
import useSWR from "swr";
import {
    Title,
    Text,
    Loader,
    ThemeIcon,
    Center,
    Stack,
    SimpleGrid,
    Select,
    Group,
} from "@mantine/core";
import { IconBooks } from "@tabler/icons-react";
import { useTeacher } from "@/modules/teacher/TeacherContext";
import { apiFetch } from "@/lib/portal";
import { PageTransition } from "@/modules/teacher/components";
import { useRouter } from "next/navigation";
import { useChat } from "@/hooks/useChat";
import { StudentProfileModal } from "@/components/StudentProfileModal";
import { BatchCard } from "./components/BatchCard";
import { deriveBatchLiveState } from "@/lib/batchLiveState";

const swrFetcher = async ([url, token]: [string, string]) =>
    apiFetch(url, token);

import { PageShell } from "@/components/PageShell";

export default function TeacherBatchesPage() {
    const { session, classes } = useTeacher();
    const token = session?.access_token || "";
    const router = useRouter();

    const { startDirectMessage } = useChat();
    const [startingDm, setStartingDm] = useState<string | null>(null);
    const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
    const [subjectFilter, setSubjectFilter] = useState<string | null>(null);
    const [gradeFilter, setGradeFilter] = useState<string | null>(null);

    const handleMessageStudent = async (studentId: string) => {
        setStartingDm(studentId);
        try {
            const convId = await startDirectMessage(studentId);
            if (convId) {
                router.push(`/chat`);
            }
        } finally {
            setStartingDm(null);
        }
    };

    const { data, isLoading } = useSWR(
        token ? ["/teacher/batches", token] : null,
        swrFetcher,
    );

    const batches = data?.batches || [];

    const subjectOptions = useMemo(
        () => Array.from(new Set(batches.map((b: any) => b.subject).filter(Boolean))) as string[],
        [batches],
    );
    const gradeOptions = useMemo(
        () => Array.from(new Set(batches.map((b: any) => b.grade).filter(Boolean))) as string[],
        [batches],
    );

    const filteredBatches = useMemo(
        () =>
            batches.filter(
                (b: any) =>
                    (!subjectFilter || b.subject === subjectFilter) &&
                    (!gradeFilter || b.grade === gradeFilter),
            ),
        [batches, subjectFilter, gradeFilter],
    );

    return (
        <PageTransition>
            <PageShell
                title="My Batches"
                icon={<IconBooks size={20} />}
                actions={
                    batches.length > 0 ? (
                        <Group gap="sm">
                            <Select
                                placeholder="Subject: All"
                                data={subjectOptions}
                                value={subjectFilter}
                                onChange={setSubjectFilter}
                                clearable
                                size="sm"
                                w={160}
                            />
                            <Select
                                placeholder="Grade: All"
                                data={gradeOptions}
                                value={gradeFilter}
                                onChange={setGradeFilter}
                                clearable
                                size="sm"
                                w={140}
                            />
                        </Group>
                    ) : undefined
                }
            >
                <div className="w-full p-6">
                    {isLoading && (
                        <Center py={80}>
                            <Loader size="lg" />
                        </Center>
                    )}

                    {!isLoading && batches.length === 0 && (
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
                                    You have no active batches yet. The admin
                                    team will assign you a batch - it&apos;ll show
                                    up here once scheduled.
                                </Text>
                            </Stack>
                        </Center>
                    )}

                    {!isLoading && batches.length > 0 && filteredBatches.length === 0 && (
                        <Center py={60}>
                            <Text c="dimmed">No batches match these filters.</Text>
                        </Center>
                    )}

                    <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="lg">
                        {filteredBatches.map((batch: any) => (
                            <BatchCard
                                key={batch.id}
                                batch={batch}
                                live={deriveBatchLiveState(classes, batch.id)}
                                startingDm={startingDm}
                                onSelectStudent={setSelectedStudent}
                                onMessageStudent={handleMessageStudent}
                            />
                        ))}
                    </SimpleGrid>

                    <StudentProfileModal
                        userId={selectedStudent?.id || ""}
                        opened={!!selectedStudent}
                        onClose={() => setSelectedStudent(null)}
                        token={token}
                    />
                </div>
            </PageShell>
        </PageTransition>
    );
}
