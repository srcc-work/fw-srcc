"use client";
import { useState, useEffect } from "react";
import useSWR from "swr";
import { PageShell } from "@/components/PageShell";
import {
    IconServer2,
    IconTool,
    IconRocket,
    IconCircleCheck,
    IconCircleX,
    IconCircleDashed,
    IconDeviceMobile,
} from "@tabler/icons-react";
import {
    Switch,
    Textarea,
    TextInput,
    Group,
    Stack,
    Text,
    Loader,
    Paper,
    Badge,
    SimpleGrid,
    SegmentedControl,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { radii } from "@/theme/tokens";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { TrendChart } from "@/components/charts/TrendChart";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PlatformSettings {
    maintenanceMode: boolean;
    maintenanceMessage: string | null;
    prelaunchMode: boolean;
    prelaunchUrl: string | null;
    // Independent of the web flags above — gates the student/teacher/parent
    // mobile apps only, so debugging the apps doesn't require also touching
    // (or being affected by) web's maintenance/prelaunch state, and vice versa.
    appsMaintenanceMode: boolean;
    appsMaintenanceMessage: string | null;
    appsPrelaunchMode: boolean;
}

type TargetType = "backend" | "frontend" | "infra" | "third-party";

interface HealthTarget {
    serviceName: string;
    type: TargetType;
    description: string;
    status: "up" | "down" | "unknown";
    responseTimeMs: number | null;
    checkedAt: string | null;
}

interface TimeSeriesPoint {
    status: string;
    responseTimeMs: number | null;
    checkedAt: string;
}

const FRIENDLY_NAMES: Record<string, string> = {
    "auth-service": "Auth Service",
    "scheduling-service": "Scheduling Service",
    "chat-webhook-service": "Chat/Webhook Service",
    "exam-service": "Exam Service",
    "recording-service": "Recording Service",
    "host.flextudy.in": "Host (Teacher)",
    "learn.flextudy.in": "Learn (Student)",
    "admin.flextudy.in": "Admin",
    "auth.flextudy.in": "Auth",
    "parents.flextudy.in": "Parents",
    "www.flextudy.in": "Landing",
    redis: "Redis",
    "ec2-backend": "EC2 Backend (Gateway)",
    cloudflare: "Cloudflare",
    livekit: "LiveKit",
};

const TYPE_LABELS: Record<TargetType, string> = {
    backend: "Backend Services",
    frontend: "Frontend Apps",
    infra: "Infrastructure",
    "third-party": "Third-Party Providers",
};

const TYPE_ORDER: TargetType[] = ["backend", "frontend", "infra", "third-party"];

function StatusBadge({ status }: { status: string }) {
    if (status === "up") return <Badge color="teal" variant="light" leftSection={<IconCircleCheck size={12} />}>Up</Badge>;
    if (status === "down") return <Badge color="red" variant="light" leftSection={<IconCircleX size={12} />}>Down</Badge>;
    return <Badge color="gray" variant="light" leftSection={<IconCircleDashed size={12} />}>Unknown</Badge>;
}

function buildServiceChartData(rows: TimeSeriesPoint[], includeDate: boolean) {
    return rows.map((r) => {
        const d = new Date(r.checkedAt);
        const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        return {
            // Beyond a 24h window the same HH:MM recurs on different days —
            // disambiguate with a short date prefix once the range is wide
            // enough for that to actually happen (7d selector).
            time: includeDate ? `${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${hm}` : hm,
            fullTime: d.toLocaleString(undefined, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
            }),
            "Response Time": r.responseTimeMs ?? 0,
            status: r.status,
        };
    });
}

function ServiceChartTooltip({ active, payload }: any) {
    if (!active || !payload?.length) return null;
    const point = payload[0]?.payload;
    if (!point) return null;
    const isUp = point.status === "up";
    return (
        <Paper withBorder shadow="md" p="xs" radius="md">
            <Text size="xs" c="dimmed" mb={4}>{point.fullTime}</Text>
            <Group gap={6} mb={2}>
                <Text size="sm" fw={600}>{point["Response Time"]}ms</Text>
                <Text size="xs" c="dimmed">latency</Text>
            </Group>
            <Badge size="xs" color={isUp ? "teal" : "red"} variant="light">
                {isUp ? "Up" : "Down"}
            </Badge>
        </Paper>
    );
}

function ServiceCard({ target, series, includeDate }: { target: HealthTarget; series: TimeSeriesPoint[]; includeDate: boolean }) {
    const chartData = buildServiceChartData(series, includeDate);
    const upPoints = series.filter((r) => r.status === "up");
    const uptimePct = series.length > 0 ? Math.round((upPoints.length / series.length) * 100) : null;
    const avgLatency = upPoints.length > 0
        ? Math.round(upPoints.reduce((sum, r) => sum + (r.responseTimeMs ?? 0), 0) / upPoints.length)
        : null;

    return (
        <Paper withBorder p="md" radius={radii.lg}>
            <Group justify="space-between" align="flex-start" mb={4}>
                <div style={{ minWidth: 0 }}>
                    <Text size="sm" fw={600} truncate>{FRIENDLY_NAMES[target.serviceName] || target.serviceName}</Text>
                    <Text size="xs" c="dimmed" truncate title={target.description}>{target.description}</Text>
                </div>
                <StatusBadge status={target.status} />
            </Group>
            <Group gap="lg" mb="sm">
                {target.responseTimeMs !== null && (
                    <Text size="xs" c="dimmed">Latest: <Text span fw={600} c={target.status === "down" ? "red" : undefined}>{target.responseTimeMs}ms</Text></Text>
                )}
                {avgLatency !== null && (
                    <Text size="xs" c="dimmed">Avg: <Text span fw={600}>{avgLatency}ms</Text></Text>
                )}
                {uptimePct !== null && (
                    <Text size="xs" c="dimmed">Uptime: <Text span fw={600}>{uptimePct}%</Text></Text>
                )}
            </Group>
            {chartData.length > 1 ? (
                <TrendChart
                    data={chartData}
                    dataKey="time"
                    series={[{ name: "Response Time", color: target.status === "down" ? "red.6" : "teal.6" }]}
                    h={220}
                    withXAxis
                    withYAxis
                    withDots
                    withLegend
                    withTooltip
                    unit="ms"
                    xAxisLabel="Time"
                    yAxisLabel="Response Time (ms)"
                    tooltipProps={{ content: ServiceChartTooltip }}
                />
            ) : (
                <Text size="xs" c="dimmed" py="xl" ta="center">Not enough data yet</Text>
            )}
        </Paper>
    );
}

export default function PlatformStatusPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";

    const { data: settingsData, mutate: mutateSettings } = useSWR(
        token ? ["/admin/platform-settings", token] : null,
        swrFetcher,
    );
    const settings: PlatformSettings | undefined = settingsData?.settings;

    const [rangeHours, setRangeHours] = useState("24");
    // keepPreviousData means switching the range keeps rendering the last
    // good chart data (instead of it dropping to empty/"Not enough data yet"
    // for every card) while the new window loads — that flash-to-empty on
    // every filter click was the actual "laggy" feeling, not slow fetching.
    // isValidating drives a subtle opacity dim instead, so the swap to the
    // new data reads as a smooth update rather than a re-render.
    const { data: healthData, isValidating: healthValidating } = useSWR(
        token ? [`/admin/platform-health?hours=${rangeHours}`, token] : null,
        swrFetcher,
        { refreshInterval: 30000, keepPreviousData: true },
    );
    const latest: HealthTarget[] = healthData?.latest || [];
    const timeSeriesByTarget: Record<string, TimeSeriesPoint[]> = healthData?.timeSeriesByTarget || {};

    const [pendingAction, setPendingAction] = useState<
        | { kind: "maintenance"; next: boolean }
        | { kind: "prelaunch"; next: boolean }
        | { kind: "apps-maintenance"; next: boolean }
        | { kind: "apps-prelaunch"; next: boolean }
        | null
    >(null);
    const [confirming, setConfirming] = useState(false);
    const [maintenanceMessage, setMaintenanceMessage] = useState("");
    const [prelaunchUrl, setPrelaunchUrl] = useState("");
    const [appsMaintenanceMessage, setAppsMaintenanceMessage] = useState("");
    const [fieldsSynced, setFieldsSynced] = useState(false);

    // Sync local text-field state from the fetched settings exactly once, so
    // typing isn't clobbered by every SWR revalidation (e.g. the toggle poll).
    useEffect(() => {
        if (settings && !fieldsSynced) {
            setMaintenanceMessage(settings.maintenanceMessage || "");
            setPrelaunchUrl(settings.prelaunchUrl || "");
            setAppsMaintenanceMessage(settings.appsMaintenanceMessage || "");
            setFieldsSynced(true);
        }
    }, [settings, fieldsSynced]);

    const TOGGLE_FIELD: Record<string, string> = {
        maintenance: "maintenanceMode",
        prelaunch: "prelaunchMode",
        "apps-maintenance": "appsMaintenanceMode",
        "apps-prelaunch": "appsPrelaunchMode",
    };
    const TOGGLE_LABEL: Record<string, string> = {
        maintenance: "Maintenance",
        prelaunch: "Pre-launch",
        "apps-maintenance": "Apps maintenance",
        "apps-prelaunch": "Apps pre-launch",
    };

    const handleConfirmToggle = async () => {
        if (!pendingAction) return;
        setConfirming(true);
        try {
            const field = TOGGLE_FIELD[pendingAction.kind];
            await apiFetch("/admin/platform-settings", token, {
                method: "PATCH",
                body: JSON.stringify({ [field]: pendingAction.next }),
            });
            notifications.show({
                title: "Updated",
                message: `${TOGGLE_LABEL[pendingAction.kind]} mode turned ${pendingAction.next ? "ON" : "OFF"}.`,
                color: "teal",
            });
            mutateSettings();
            setPendingAction(null);
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        } finally {
            setConfirming(false);
        }
    };

    const saveMaintenanceMessage = async () => {
        try {
            await apiFetch("/admin/platform-settings", token, {
                method: "PATCH",
                body: JSON.stringify({ maintenanceMessage: maintenanceMessage || null }),
            });
            notifications.show({ title: "Saved", message: "Maintenance message updated.", color: "teal" });
            mutateSettings();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const savePrelaunchUrl = async () => {
        try {
            await apiFetch("/admin/platform-settings", token, {
                method: "PATCH",
                body: JSON.stringify({ prelaunchUrl: prelaunchUrl || null }),
            });
            notifications.show({ title: "Saved", message: "Pre-launch URL updated.", color: "teal" });
            mutateSettings();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    const saveAppsMaintenanceMessage = async () => {
        try {
            await apiFetch("/admin/platform-settings", token, {
                method: "PATCH",
                body: JSON.stringify({ appsMaintenanceMessage: appsMaintenanceMessage || null }),
            });
            notifications.show({ title: "Saved", message: "Apps maintenance message updated.", color: "teal" });
            mutateSettings();
        } catch (err: any) {
            notifications.show({ title: "Error", message: err.message, color: "red" });
        }
    };

    return (
        <PageShell title="Platform Status" icon={<IconServer2 size={20} />}>
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                {!settings ? (
                    <div className="flex justify-center py-12"><Loader color="blue" /></div>
                ) : (
                    <Stack gap="xl">
                        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                            <Paper withBorder p="md" radius={radii.lg}>
                                <Group justify="space-between" mb="xs">
                                    <Group gap={8}>
                                        <IconTool size={18} />
                                        <Text fw={700}>Maintenance Mode</Text>
                                    </Group>
                                    <Switch
                                        checked={settings.maintenanceMode}
                                        onChange={(e) => setPendingAction({ kind: "maintenance", next: e.currentTarget.checked })}
                                        color="red"
                                    />
                                </Group>
                                <Text size="xs" c="dimmed" mb="sm">
                                    When on, landing/auth/host/learn/parents all show a maintenance page instead of the real app. Admin is never gated by this.
                                </Text>
                                <Textarea
                                    placeholder="Optional custom message shown to users"
                                    value={maintenanceMessage}
                                    onChange={(e) => setMaintenanceMessage(e.currentTarget.value)}
                                    onBlur={saveMaintenanceMessage}
                                    autosize
                                    minRows={2}
                                />
                            </Paper>

                            <Paper withBorder p="md" radius={radii.lg}>
                                <Group justify="space-between" mb="xs">
                                    <Group gap={8}>
                                        <IconRocket size={18} />
                                        <Text fw={700}>Pre-launch Mode</Text>
                                    </Group>
                                    <Switch
                                        checked={settings.prelaunchMode}
                                        onChange={(e) => setPendingAction({ kind: "prelaunch", next: e.currentTarget.checked })}
                                        color="orange"
                                    />
                                </Group>
                                <Text size="xs" c="dimmed" mb="sm">
                                    When on, the public landing site redirects every visitor to the waitlist page below instead of the real homepage.
                                </Text>
                                <TextInput
                                    placeholder="https://your-prelaunch-site.vercel.app"
                                    value={prelaunchUrl}
                                    onChange={(e) => setPrelaunchUrl(e.currentTarget.value)}
                                    onBlur={savePrelaunchUrl}
                                />
                            </Paper>
                        </SimpleGrid>

                        <Stack gap="xs">
                            <Group gap={8}>
                                <IconDeviceMobile size={16} />
                                <Text fw={700} size="sm" c="dimmed" tt="uppercase">Mobile Apps (student · teacher · parent)</Text>
                            </Group>
                            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                                <Paper withBorder p="md" radius={radii.lg}>
                                    <Group justify="space-between" mb="xs">
                                        <Group gap={8}>
                                            <IconTool size={18} />
                                            <Text fw={700}>Apps Maintenance Mode</Text>
                                        </Group>
                                        <Switch
                                            checked={settings.appsMaintenanceMode}
                                            onChange={(e) => setPendingAction({ kind: "apps-maintenance", next: e.currentTarget.checked })}
                                            color="red"
                                        />
                                    </Group>
                                    <Text size="xs" c="dimmed" mb="sm">
                                        Independent of Maintenance Mode above — when on, every mobile app (student/teacher/parent) shows a maintenance screen instead of the real app, regardless of the web toggle.
                                    </Text>
                                    <Textarea
                                        placeholder="Optional custom message shown in the apps"
                                        value={appsMaintenanceMessage}
                                        onChange={(e) => setAppsMaintenanceMessage(e.currentTarget.value)}
                                        onBlur={saveAppsMaintenanceMessage}
                                        autosize
                                        minRows={2}
                                    />
                                </Paper>

                                <Paper withBorder p="md" radius={radii.lg}>
                                    <Group justify="space-between" mb="xs">
                                        <Group gap={8}>
                                            <IconRocket size={18} />
                                            <Text fw={700}>Apps Pre-launch Mode</Text>
                                        </Group>
                                        <Switch
                                            checked={settings.appsPrelaunchMode}
                                            onChange={(e) => setPendingAction({ kind: "apps-prelaunch", next: e.currentTarget.checked })}
                                            color="orange"
                                        />
                                    </Group>
                                    <Text size="xs" c="dimmed">
                                        Independent of Pre-launch Mode above — when on, every mobile app shows an in-app waitlist screen instead of the real app, regardless of the web toggle.
                                    </Text>
                                </Paper>
                            </SimpleGrid>
                        </Stack>

                        <Group justify="space-between" align="center">
                            <Text fw={700}>Service Health</Text>
                            <SegmentedControl
                                size="xs"
                                value={rangeHours}
                                onChange={setRangeHours}
                                data={[
                                    { label: "1h", value: "1" },
                                    { label: "6h", value: "6" },
                                    { label: "24h", value: "24" },
                                    { label: "7d", value: "168" },
                                ]}
                            />
                        </Group>

                        <Stack
                            gap="xl"
                            style={{
                                opacity: healthValidating ? 0.6 : 1,
                                transition: "opacity 200ms ease",
                            }}
                        >
                            {TYPE_ORDER.map((type) => {
                                const targets = latest.filter((t) => t.type === type);
                                if (targets.length === 0) return null;
                                return (
                                    <div key={type}>
                                        <Text fw={700} mb="sm">{TYPE_LABELS[type]}</Text>
                                        <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                                            {targets.map((t) => (
                                                <ServiceCard
                                                    key={t.serviceName}
                                                    target={t}
                                                    series={timeSeriesByTarget[t.serviceName] || []}
                                                    includeDate={Number(rangeHours) > 24}
                                                />
                                            ))}
                                        </SimpleGrid>
                                    </div>
                                );
                            })}
                        </Stack>
                    </Stack>
                )}
            </div>

            <ConfirmModal
                opened={!!pendingAction}
                onClose={() => setPendingAction(null)}
                title={pendingAction ? `Turn ${TOGGLE_LABEL[pendingAction.kind].toLowerCase()} mode ${pendingAction.next ? "ON" : "OFF"}?` : ""}
                message={
                    pendingAction?.kind === "maintenance"
                        ? pendingAction.next
                            ? "Every visitor to landing, auth, host, learn, and parents will immediately see a maintenance page instead of the real app. Admin stays accessible so you can turn this back off."
                            : "The platform will immediately be accessible to everyone again."
                        : pendingAction?.kind === "prelaunch"
                          ? pendingAction.next
                              ? "Every visitor to the public landing site will be redirected to the waitlist page instead of seeing the real homepage. Make sure the pre-launch URL below is correct first."
                              : "The public landing site will immediately show the real homepage again."
                          : pendingAction?.kind === "apps-maintenance"
                            ? pendingAction.next
                                ? "Every user opening the student, teacher, or parent app — including already-logged-in ones — will immediately see a maintenance screen instead of the real app. This is separate from the web Maintenance Mode toggle."
                                : "The mobile apps will immediately be accessible to everyone again."
                            : pendingAction?.kind === "apps-prelaunch"
                              ? pendingAction.next
                                  ? "Every user opening the student, teacher, or parent app will see an in-app waitlist screen instead of the real app. This is separate from the web Pre-launch Mode toggle."
                                  : "The mobile apps will immediately show the real app again."
                              : ""
                }
                confirmLabel={pendingAction?.next ? "Turn On" : "Turn Off"}
                danger={!!pendingAction?.next}
                loading={confirming}
                onConfirm={handleConfirmToggle}
            />
        </PageShell>
    );
}
