"use client";

import {
    Title,
    Text,
    Paper,
    Badge,
    Group,
    Stack,
    Loader,
    Box,
    Button,
    ActionIcon,
    Grid,
    Container,
    useMantineColorScheme,
} from "@mantine/core";
import {
    IconFileText,
    IconClock,
    IconUsers,
    IconList,
    IconShield,
    IconBook,
    IconEdit,
    IconTrash,
    IconPlus,
} from "@tabler/icons-react";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { colors, radii } from "@/theme/tokens";
import useSWR from "swr";
import { useMemo } from "react";

// ============================================================================
// Types
// ============================================================================

interface Exam {
    id: string;
    title: string;
    status: "PUBLISHED" | "DRAFT" | "ARCHIVED";
    category?: string;
    courseTitle?: string;
    questionCount?: number;
    submissionCount?: number;
    durationMinutes?: number | null;
}

interface ExamsResponse {
    success: boolean;
    exams: Exam[];
    error?: string;
}

// ============================================================================
// Constants
// ============================================================================

const STATUS_CONFIG = {
    PUBLISHED: { color: "teal", label: "Published" },
    DRAFT: { color: "orange", label: "Draft" },
    ARCHIVED: { color: "gray", label: "Archived" },
} as const;

// ============================================================================
// Fetcher
// ============================================================================

const swrFetcher = async ([url, token]: [string, string]) => {
    const res = await apiFetch(url, token);
    if (!res.success) throw new Error(res.error || "Failed to fetch exams");
    return res;
};

// ============================================================================
// Component
// ============================================================================

export default function AdminExercisesPage() {
    // Hooks
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";

    // Data fetching
    const { data, isLoading, error, mutate } = useSWR<ExamsResponse>(
        token ? ["/teacher/exams", token] : null,
        swrFetcher,
    );

    const exams = data?.exams || [];

    // Derived state
    const categories = useMemo(
        () => Array.from(new Set(exams.map((e) => e.category || "General"))),
        [exams],
    );

    // ==========================================================================
    // Render helpers
    // ==========================================================================

    const renderLoading = () => (
        <Box
            style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: 300,
            }}
        >
            <Loader color={c.primary} />
        </Box>
    );

    const renderError = () => (
        <Box py="lg" px="md">
            <Paper
                withBorder
                p="xl"
                radius={radii.lg}
                style={{ borderColor: colors.danger, textAlign: "center" }}
            >
                <Text c="red" size="sm" mb="md">
                    Failed to load exercises. Please try again.
                </Text>
                <Button variant="light" color="red" onClick={() => mutate()}>
                    Retry
                </Button>
            </Paper>
        </Box>
    );

    const renderEmptyState = () => (
        <Paper
            withBorder
            p="xl"
            radius={radii.lg}
            style={{ borderColor: c.border, textAlign: "center" }}
        >
            <IconFileText
                size={40}
                color={c.textMuted}
                style={{
                    opacity: 0.3,
                    margin: "0 auto 12px",
                    display: "block",
                }}
            />
            <Text c="dimmed" size="sm" mb="md">
                No exercises found. Teachers can create them from the Host
                portal.
            </Text>
            <Button
                variant="light"
                color="ocean"
                leftSection={<IconPlus size={16} />}
            >
                Create New Exercise
            </Button>
        </Paper>
    );

    const renderStatusBadge = (status: Exam["status"]) => {
        const config = STATUS_CONFIG[status] || STATUS_CONFIG.DRAFT;
        return (
            <Badge color={config.color} variant="light" size="sm" radius="xl">
                {config.label}
            </Badge>
        );
    };

    const renderExamCard = (exam: Exam) => (
        <Paper
            key={exam.id}
            withBorder
            p="md"
            radius={radii.lg}
            shadow="xs"
            style={{ borderColor: c.border }}
        >
            {/* Header */}
            <Group justify="space-between" mb={12}>
                {renderStatusBadge(exam.status)}
                <Group gap={4}>
                    <IconList size={14} color={c.textMuted} />
                    <Text size="xs" c="dimmed">
                        {exam.questionCount || 0} Qs
                    </Text>
                </Group>
            </Group>

            {/* Title */}
            <Text fw={600} mb={4} style={{ color: c.textPrimary }}>
                {exam.title}
            </Text>

            {/* Course */}
            <Group gap={6} mb={8}>
                <IconBook size={14} color={c.textMuted} />
                <Text size="xs" c="dimmed">
                    {exam.courseTitle || "Unassigned"}
                </Text>
            </Group>

            {/* Footer */}
            <Group
                gap={12}
                pt={8}
                style={{ borderTop: `1px solid ${c.border}` }}
            >
                {exam.durationMinutes ? (
                    <Group gap={4}>
                        <IconClock size={14} color={c.textMuted} />
                        <Text size="xs" c="dimmed">
                            {exam.durationMinutes}m
                        </Text>
                    </Group>
                ) : (
                    <Group gap={4}>
                        <IconShield size={14} color={c.textMuted} />
                        <Text size="xs" c="dimmed">
                            Untimed
                        </Text>
                    </Group>
                )}

                <Group gap={4} ml="auto">
                    <IconUsers size={14} color={c.textMuted} />
                    <Text size="xs" c="dimmed">
                        {exam.submissionCount || 0} subs
                    </Text>
                </Group>

                {/* Admin Actions */}
                <Group gap={2}>
                    <ActionIcon variant="light" color="blue" size="sm">
                        <IconEdit size={16} />
                    </ActionIcon>
                    <ActionIcon variant="light" color="red" size="sm">
                        <IconTrash size={16} />
                    </ActionIcon>
                </Group>
            </Group>
        </Paper>
    );

    const renderCategorySection = (category: string) => {
        const categoryExams = exams.filter(
            (e) => (e.category || "General") === category,
        );

        return (
            <Box key={category}>
                {/* Category Header */}
                <Group gap={12} mb={16} align="center">
                    <Text
                        fw={700}
                        size="lg"
                        style={{ color: c.textPrimary }}
                    >
                        {category}
                    </Text>
                    <Box
                        style={{
                            flex: 1,
                            height: 1,
                            background: c.border,
                        }}
                    />
                    <Badge color="gray" size="sm" radius="xl">
                        {categoryExams.length}
                    </Badge>
                </Group>

                {/* Exam Cards Grid */}
                <Grid>
                    {categoryExams.map((exam) => (
                        <Grid.Col
                            key={exam.id}
                            span={{ base: 12, sm: 6, lg: 4 }}
                        >
                            {renderExamCard(exam)}
                        </Grid.Col>
                    ))}
                </Grid>
            </Box>
        );
    };

    const renderContent = () => (
        <Stack gap="xl">{categories.map(renderCategorySection)}</Stack>
    );

    // ==========================================================================
    // Main render
    // ==========================================================================

    if (isLoading) return renderLoading();
    if (error) return renderError();

    return (
        <Container fluid py="lg" px="md">
            {/* Header */}
            <Group justify="space-between" mb="xl">
                <div>
                    <Title order={2} style={{ color: c.textPrimary }}>
                        Exercises & Tests
                    </Title>
                    <Text size="sm" c="dimmed" mt={2}>
                        Manage all exercises across your organization
                    </Text>
                </div>
                <Group>
                    <Badge color="ocean" size="lg" radius="xl" variant="light">
                        {exams.length} total
                    </Badge>
                    <Button
                        variant="filled"
                        color="ocean"
                        leftSection={<IconPlus size={16} />}
                    >
                        New Exercise
                    </Button>
                </Group>
            </Group>

            {/* Content */}
            {exams.length === 0 ? renderEmptyState() : renderContent()}
        </Container>
    );
}
