"use client";
import { useState, useEffect } from "react";
import useSWR from "swr";
import { Gear1, ChevronDown } from "@tailgrids/icons";
import { Chip, type ChipTone } from "@/components/ui/Chip";
import { StatCard, StatStrip } from "@/components/ui/StatCard";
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

const STATUS_TONE: Record<string, ChipTone> = { up: "success", down: "danger", unknown: "neutral" };
const STATUS_LABEL: Record<string, string> = { up: "Up", down: "Down", unknown: "Unknown" };

function StatusChip({ status }: { status: string }) {
    return <Chip tone={STATUS_TONE[status] ?? "neutral"}>{STATUS_LABEL[status] ?? "Unknown"}</Chip>;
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
    return (
        <div className="rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700">
            <p className="mb-1 text-xs text-slate-500">{point.fullTime}</p>
            <div className="mb-1 flex items-center gap-1.5">
                <span className="text-sm font-semibold">{point["Response Time"]}ms</span>
                <span className="text-xs text-slate-500">latency</span>
            </div>
            <StatusChip status={point.status} />
        </div>
    );
}

function serviceStats(series: TimeSeriesPoint[]) {
    const up = series.filter((r) => r.status === "up");
    return {
        uptimePct: series.length > 0 ? Math.round((up.length / series.length) * 100) : null,
        avgLatency: up.length > 0 ? Math.round(up.reduce((sum, r) => sum + (r.responseTimeMs ?? 0), 0) / up.length) : null,
    };
}

function Metric({ label, value, danger }: { label: string; value: string; danger?: boolean }) {
    return (
        <span className="hidden text-right md:block">
            <span className={`block text-sm font-semibold tabular-nums ${danger ? "text-red-600" : ""}`}>{value}</span>
            <span className="block text-[11px] uppercase tracking-wide text-slate-500">{label}</span>
        </span>
    );
}

/** One ruled row per service; opening it reveals the latency chart inline. */
function ServiceRow({ target, series, includeDate, open, onToggle }: { target: HealthTarget; series: TimeSeriesPoint[]; includeDate: boolean; open: boolean; onToggle: () => void }) {
    const { uptimePct, avgLatency } = serviceStats(series);
    const chartData = buildServiceChartData(series, includeDate);
    return (
        <li>
            <button
                type="button"
                onClick={onToggle}
                aria-expanded={open}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 px-5 py-3.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 md:grid-cols-[minmax(0,1.6fr)_repeat(3,5.5rem)_5rem_1.25rem]"
            >
                <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{FRIENDLY_NAMES[target.serviceName] || target.serviceName}</span>
                    <span className="block truncate text-xs text-slate-500" title={target.description}>{target.description}</span>
                </span>
                <Metric label="Latest" value={target.responseTimeMs !== null ? `${target.responseTimeMs}ms` : "-"} danger={target.status === "down"} />
                <Metric label="Average" value={avgLatency !== null ? `${avgLatency}ms` : "-"} />
                <Metric label="Uptime" value={uptimePct !== null ? `${uptimePct}%` : "-"} />
                <span className="justify-self-end"><StatusChip status={target.status} /></span>
                <ChevronDown size={16} className={`hidden shrink-0 text-slate-400 transition-transform md:block ${open ? "rotate-180" : ""}`} />
            </button>
            {open && (
                <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                    {chartData.length > 1 ? (
                        <TrendChart
                            data={chartData}
                            dataKey="time"
                            series={[{ name: "Response Time", color: target.status === "down" ? "red.6" : "teal.6" }]}
                            h={200}
                            withDots
                            unit="ms"
                            tooltipContent={ServiceChartTooltip}
                        />
                    ) : (
                        <p className="py-6 text-center text-xs text-slate-500">Not enough data yet</p>
                    )}
                </div>
            )}
        </li>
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
    const [openService, setOpenService] = useState<string | null>(null);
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

    const upCount = latest.filter((t) => t.status === "up").length;
    const downCount = latest.filter((t) => t.status === "down").length;
    const latencies = latest.map((t) => t.responseTimeMs).filter((v): v is number => v !== null);
    const avgNow = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null;

    return (
        <div className="w-full">
            <div className="mx-auto w-full max-w-[1280px] flex-1 p-4 sm:p-6">
                {!settings ? (
                    <div className="flex justify-center py-12">
                        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                    </div>
                ) : (
                    <div className="flex flex-col gap-6">
                        <StatStrip minCell={170}>
                            <StatCard label="Services up" value={`${upCount}/${latest.length}`} hint={downCount > 0 ? `${downCount} down` : upCount === 0 ? "No checks recorded yet" : upCount === latest.length ? "All healthy" : "Some not yet checked"} />
                            <StatCard label="Services down" value={downCount} hint={downCount > 0 ? "Needs attention" : "None"} />
                            <StatCard label="Avg latency" value={avgNow !== null ? `${avgNow}ms` : "-"} hint="Latest checks" />
                            <StatCard
                                label="Maintenance"
                                value={settings.maintenanceMode ? "On" : "Off"}
                                hint={settings.maintenanceMode ? "Users see a maintenance page" : "Platform open to everyone"}
                            />
                        </StatStrip>

                        <section className="rounded-2xl border border-slate-200 dark:border-slate-800">
                            <div className="flex items-center justify-between gap-4 px-5 py-4">
                                <div className="flex min-w-0 items-start gap-3">
                                    <Gear1 size={18} className="mt-0.5 shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold">Maintenance mode</p>
                                        <p className="text-xs text-slate-500">
                                            When on, login, teach and class all show a maintenance page instead of the real app. Admin is never gated by this.
                                        </p>
                                    </div>
                                </div>
                                <Switch
                                    checked={settings.maintenanceMode}
                                    onChange={(checked) => setPendingAction({ kind: "maintenance", next: checked })}
                                />
                            </div>
                            <div className="border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                                <Textarea
                                    placeholder="Optional custom message shown to users"
                                    value={maintenanceMessage}
                                    onChange={setMaintenanceMessage}
                                    onBlur={saveMaintenanceMessage}
                                    minRows={2}
                                />
                            </div>
                        </section>

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-sm font-bold uppercase tracking-wider">Service health</h2>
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

                        <div className="flex flex-col gap-6 transition-opacity duration-200" style={{ opacity: healthValidating ? 0.6 : 1 }}>
                            {TYPE_ORDER.map((type) => {
                                const targets = latest.filter((t) => t.type === type);
                                if (targets.length === 0) return null;
                                return (
                                    <section key={type}>
                                        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{TYPE_LABELS[type]}</p>
                                        <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                                            {targets.map((t) => (
                                                <ServiceRow
                                                    key={t.serviceName}
                                                    target={t}
                                                    series={timeSeriesByTarget[t.serviceName] || []}
                                                    includeDate={Number(rangeHours) > 24}
                                                    open={openService === t.serviceName}
                                                    onToggle={() => setOpenService(openService === t.serviceName ? null : t.serviceName)}
                                                />
                                            ))}
                                        </ul>
                                    </section>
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
                        ? "Every visitor to login, teach, and class will immediately see a maintenance page instead of the real app. Admin stays accessible so you can turn this back off."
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
