"use client";
import { useState, useEffect } from "react";
import useSWR from "swr";
import { Gear1, CheckCircle1, XmarkCircle } from "@tailgrids/icons";
import { IconServer2, IconCircleDashed } from "@tabler/icons-react";
import { Switch, Textarea, SegmentedControl } from "@/components/ui/FormFields";
import { useNotifications } from "@/lib/toast";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { TrendChart } from "@/components/charts/TrendChart";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PlatformSettings {
    maintenanceMode: boolean;
    maintenanceMessage: string | null;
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
    "teach-frontend": "Teach (Teacher)",
    "class-frontend": "Class (Student)",
    "admin-frontend": "Admin",
    "login-frontend": "Login",
    "landing-frontend": "Landing",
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

function Badge({ children, color, icon }: { children: React.ReactNode; color: string; icon?: React.ReactNode }) {
    return (
        <span
            className="inline-flex items-center gap-1 text-xs font-medium rounded-full px-2 py-0.5 text-white"
            style={{ backgroundColor: color }}
        >
            {icon}
            {children}
        </span>
    );
}

function StatusBadge({ status }: { status: string }) {
    if (status === "up") return <Badge color="#059669" icon={<CheckCircle1 size={12} />}>Up</Badge>;
    if (status === "down") return <Badge color="#DC2626" icon={<XmarkCircle size={12} />}>Down</Badge>;
    return <Badge color="#64748B" icon={<IconCircleDashed size={12} />}>Unknown</Badge>;
}

function buildServiceChartData(rows: TimeSeriesPoint[], includeDate: boolean) {
    return rows.map((r) => {
        const d = new Date(r.checkedAt);
        const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        return {
            // Beyond a 24h window the same HH:MM recurs on different days -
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
        <div className="rounded-lg border shadow-md p-2 bg-white" style={{ borderColor: "#E2E8F0" }}>
            <p className="text-xs text-slate-500 mb-1">{point.fullTime}</p>
            <div className="flex items-center gap-1.5 mb-1">
                <span className="text-sm font-semibold">{point["Response Time"]}ms</span>
                <span className="text-xs text-slate-500">latency</span>
            </div>
            <Badge color={isUp ? "#059669" : "#DC2626"}>{isUp ? "Up" : "Down"}</Badge>
        </div>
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
        <div className="rounded-2xl border p-4" style={{ borderColor: "var(--border)" }}>
            <div className="flex items-start justify-between mb-1">
                <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{FRIENDLY_NAMES[target.serviceName] || target.serviceName}</p>
                    <p className="text-xs text-slate-500 truncate" title={target.description}>{target.description}</p>
                </div>
                <StatusBadge status={target.status} />
            </div>
            <div className="flex items-center gap-5 mb-3">
                {target.responseTimeMs !== null && (
                    <span className="text-xs text-slate-500">
                        Latest: <span className="font-semibold" style={{ color: target.status === "down" ? "#DC2626" : undefined }}>{target.responseTimeMs}ms</span>
                    </span>
                )}
                {avgLatency !== null && (
                    <span className="text-xs text-slate-500">Avg: <span className="font-semibold">{avgLatency}ms</span></span>
                )}
                {uptimePct !== null && (
                    <span className="text-xs text-slate-500">Uptime: <span className="font-semibold">{uptimePct}%</span></span>
                )}
            </div>
            {chartData.length > 1 ? (
                <TrendChart
                    data={chartData}
                    dataKey="time"
                    series={[{ name: "Response Time", color: target.status === "down" ? "red.6" : "teal.6" }]}
                    h={220}
                    withDots
                    unit="ms"
                    xAxisLabel="Time"
                    yAxisLabel="Response Time (ms)"
                    tooltipContent={ServiceChartTooltip}
                />
            ) : (
                <p className="text-xs text-slate-500 py-8 text-center">Not enough data yet</p>
            )}
        </div>
    );
}

export default function PlatformStatusPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const notifications = useNotifications();

    const { data: settingsData, mutate: mutateSettings } = useSWR(
        token ? ["/admin/platform-settings", token] : null,
        swrFetcher,
    );
    const settings: PlatformSettings | undefined = settingsData?.settings;

    const [rangeHours, setRangeHours] = useState("24");
    // keepPreviousData means switching the range keeps rendering the last
    // good chart data (instead of it dropping to empty/"Not enough data yet"
    // for every card) while the new window loads - that flash-to-empty on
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
        { kind: "maintenance"; next: boolean } | null
    >(null);
    const [confirming, setConfirming] = useState(false);
    const [maintenanceMessage, setMaintenanceMessage] = useState("");
    const [fieldsSynced, setFieldsSynced] = useState(false);

    // Sync local text-field state from the fetched settings exactly once, so
    // typing isn't clobbered by every SWR revalidation (e.g. the toggle poll).
    useEffect(() => {
        if (settings && !fieldsSynced) {
            setMaintenanceMessage(settings.maintenanceMessage || "");
            setFieldsSynced(true);
        }
    }, [settings, fieldsSynced]);

    const TOGGLE_FIELD: Record<string, string> = {
        maintenance: "maintenanceMode",
    };
    const TOGGLE_LABEL: Record<string, string> = {
        maintenance: "Maintenance",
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

    return (
        <div className="w-full">
            <div className="flex-1 p-6 w-full max-w-[1400px] mx-auto">
                {!settings ? (
                    <div className="flex justify-center py-12">
                        <div className="w-7 h-7 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin" />
                    </div>
                ) : (
                    <div className="flex flex-col gap-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="rounded-2xl border p-4" style={{ borderColor: "var(--border)" }}>
                                <div className="flex items-center justify-between mb-2">
                                    <div className="flex items-center gap-2">
                                        <Gear1 size={18} />
                                        <span className="font-bold">Maintenance Mode</span>
                                    </div>
                                    <Switch
                                        checked={settings.maintenanceMode}
                                        onChange={(checked) => setPendingAction({ kind: "maintenance", next: checked })}
                                    />
                                </div>
                                <p className="text-xs text-slate-500 mb-3">
                                    When on, login, teach and class all show a maintenance page instead of the real app. Admin is never gated by this.
                                </p>
                                <Textarea
                                    placeholder="Optional custom message shown to users"
                                    value={maintenanceMessage}
                                    onChange={setMaintenanceMessage}
                                    onBlur={saveMaintenanceMessage}
                                    minRows={2}
                                />
                            </div>
                        </div>

                        <div className="flex items-center justify-between">
                            <span className="font-bold">Service Health</span>
                            <SegmentedControl
                                value={rangeHours}
                                onChange={setRangeHours}
                                data={[
                                    { label: "1h", value: "1" },
                                    { label: "6h", value: "6" },
                                    { label: "24h", value: "24" },
                                    { label: "7d", value: "168" },
                                ]}
                            />
                        </div>

                        <div
                            className="flex flex-col gap-8"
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
                                        <p className="font-bold mb-3">{TYPE_LABELS[type]}</p>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            {targets.map((t) => (
                                                <ServiceCard
                                                    key={t.serviceName}
                                                    target={t}
                                                    series={timeSeriesByTarget[t.serviceName] || []}
                                                    includeDate={Number(rangeHours) > 24}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            <ConfirmModal
                opened={!!pendingAction}
                onClose={() => setPendingAction(null)}
                title={pendingAction ? `Turn ${TOGGLE_LABEL[pendingAction.kind].toLowerCase()} mode ${pendingAction.next ? "ON" : "OFF"}?` : ""}
                message={
                    pendingAction?.next
                        ? "Every visitor to auth, host, and learn will immediately see a maintenance page instead of the real app. Admin stays accessible so you can turn this back off."
                        : "The platform will immediately be accessible to everyone again."
                }
                confirmLabel={pendingAction?.next ? "Turn On" : "Turn Off"}
                danger={!!pendingAction?.next}
                loading={confirming}
                onConfirm={handleConfirmToggle}
            />
        </div>
    );
}
