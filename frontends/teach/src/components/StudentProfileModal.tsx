"use client";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { CompareChart } from "@/components/charts/CompareChart";
import { Comment1, CalendarTime, Hat1, CertificateBadge1 } from "@tailgrids/icons";
import { ClockThree } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface StudentDetailResponse {
    student: {
        id: string;
        fullName: string;
        location: string | null;
        grade: string | null;
        city: string | null;
    };
    sharedBatches: { id: string; name: string; subject: string; grade: string }[];
    attendance: {
        totalClasses: number;
        attended: number;
        attendanceRate: number;
        lastAttended: { classId: string; subject: string; batchName: string; date: string; durationMinutes: number; percentage: number; status: string } | null;
        recentClasses: { classId: string; subject: string; date: string; durationMinutes: number; percentage: number; status: string }[];
    };
    performance: {
        examsTaken: number;
        averageScorePercent: number | null;
        recentSubmissions: { examTitle: string; score: number | null; maxScore: number | null; submittedAt: number | null; status: string }[];
    };
}

const STATUS_HEX: Record<string, string> = { PRESENT: "#11224E", PARTIAL: "#CA8A04", ABSENT: "#DC2626" };

function Badge({ children, hex, variant = "light" }: { children: React.ReactNode; hex: string; variant?: "light" | "outline" }) {
    // All badges render solid+white, never tint+matching-text (locked "no duotone" rule).
    return (
        <span
            className="text-xs font-medium rounded-full px-2.5 py-1 inline-block"
            style={
                variant === "outline"
                    ? { border: `1px solid ${hex}`, color: hex, fontFamily: "monospace" }
                    : { backgroundColor: hex, color: "#fff" }
            }
        >
            {children}
        </span>
    );
}

function RingProgress({ value, color, size = 110, thickness = 11 }: { value: number; color: string; size?: number; thickness?: number }) {
    const radius = (size - thickness) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - Math.min(value, 100) / 100);
    return (
        <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
                <circle cx={size / 2} cy={size / 2} r={radius} stroke="#E2E8F0" strokeWidth={thickness} fill="none" className="dark:opacity-20" />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={color}
                    strokeWidth={thickness}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center font-extrabold text-lg">
                {value}%
            </div>
        </div>
    );
}

function InfoField({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-bold uppercase mb-0.5 text-[var(--text-muted)]">{label}</p>
            <p className="text-sm font-medium">{value}</p>
        </div>
    );
}

export function StudentProfileModal({
    userId,
    opened,
    onClose,
    token,
}: {
    userId: string;
    opened: boolean;
    onClose: () => void;
    token: string;
}) {
    const router = useRouter();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const { data, isLoading } = useSWR(
        opened && userId && token ? [`/teacher/students/${userId}`, token] : null,
        swrFetcher,
    );
    const detail: StudentDetailResponse | null = data?.success ? data : null;

    const chartData = detail
        ? detail.attendance.recentClasses
              .slice()
              .reverse()
              .map((c) => ({
                  date: new Date(c.date).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
                  attendance: c.percentage,
              }))
        : [];

    if (!opened) return null;

    return (
        <Modal opened={opened} onClose={onClose} title="Student record" size="xl" noPadding>
            <div style={{ height: "88vh", display: "flex", flexDirection: "column" }}>
                {(isLoading || !data) && (
                    <div className="flex-1 flex items-center justify-center">
                        <span className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block dark:border-slate-700" />
                    </div>
                )}

                {!isLoading && data && !data.success && (
                    <div className="flex-1 flex items-center justify-center">
                        <p className="text-sm text-[var(--text-muted)]">{data.error || "Couldn't load this student's profile."}</p>
                    </div>
                )}

                {!isLoading && detail && (
                    <>
                        {/* Fixed header - identity block never scrolls out of view. */}
                        <div className="shrink-0 px-8 py-6" style={{ borderBottom: `1px solid ${c.border}` }}>
                            <div className="flex items-center gap-4 flex-nowrap">
                                <div
                                    className="shrink-0 flex items-center justify-center rounded-full font-bold text-white"
                                    style={{ width: 72, height: 72, backgroundColor: colors.primary, fontSize: 28 }}
                                >
                                    {detail.student.fullName?.[0]?.toUpperCase()}
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <p className="font-extrabold text-xl truncate">{detail.student.fullName}</p>
                                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                        <Badge hex="#64748B" variant="outline">ID {shortId(detail.student.id)}</Badge>
                                        {detail.student.grade && <Badge hex="#F87B1B">{detail.student.grade}</Badge>}
                                        {detail.sharedBatches.map((b) => (
                                            <Badge key={b.id} hex={colors.primary}>{b.subject}</Badge>
                                        ))}
                                    </div>
                                </div>
                                <Button variant="subtle" color="gray" onClick={onClose}>
                                    Close
                                </Button>
                            </div>
                        </div>

                        {/* Scrollable body - everything else. */}
                        <div className="flex-1 overflow-y-auto px-8 py-6">
                            <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-8 items-start">
                                <div className="flex flex-col gap-5">
                                    <div className="rounded-2xl p-4" style={{ border: `1px solid ${c.border}` }}>
                                        <p className="text-xs font-bold uppercase mb-3 text-[var(--text-muted)]">Profile</p>
                                        <div className="flex flex-col gap-3">
                                            <InfoField label="City" value={detail.student.city || detail.student.location || "-"} />
                                        </div>
                                    </div>

                                    <div className="rounded-2xl p-4" style={{ border: `1px solid ${c.border}` }}>
                                        <div className="flex items-center gap-1.5 mb-3">
                                            <Hat1 size={14} className="text-[var(--text-muted)]" />
                                            <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Shared Batches</p>
                                        </div>
                                        <div className="flex flex-col gap-2">
                                            {detail.sharedBatches.map((b) => (
                                                <div key={b.id}>
                                                    <p className="text-sm font-semibold">{b.subject} - {b.grade}</p>
                                                    <p className="text-xs text-[var(--text-muted)]">{b.name}</p>
                                                </div>
                                            ))}
                                            {detail.sharedBatches.length === 0 && (
                                                <p className="text-sm text-[var(--text-muted)]">No shared batches found.</p>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-5">
                                    <div className="rounded-2xl p-5" style={{ border: `1px solid ${c.border}` }}>
                                        <div className="flex items-center gap-1.5 mb-4">
                                            <CalendarTime size={14} className="text-[var(--text-muted)]" />
                                            <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Attendance</p>
                                        </div>
                                        <div className="flex items-center gap-6 flex-nowrap">
                                            <RingProgress
                                                value={detail.attendance.attendanceRate}
                                                color={detail.attendance.attendanceRate >= 80 ? "#11224E" : detail.attendance.attendanceRate >= 50 ? "#CA8A04" : "#DC2626"}
                                            />
                                            <div className="flex flex-col gap-1.5" style={{ flex: 1 }}>
                                                <p className="text-sm">
                                                    Attended <strong>{detail.attendance.attended}</strong> of{" "}
                                                    <strong>{detail.attendance.totalClasses}</strong> classes held
                                                </p>
                                                {detail.attendance.lastAttended ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <ClockThree size={14} className="text-[var(--text-muted)]" />
                                                        <p className="text-sm text-[var(--text-muted)]">
                                                            Last attended <strong>{detail.attendance.lastAttended.subject}</strong> on{" "}
                                                            {new Date(detail.attendance.lastAttended.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                                                            {" "}for {detail.attendance.lastAttended.durationMinutes} min
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <p className="text-sm text-[var(--text-muted)]">No completed classes attended yet.</p>
                                                )}
                                            </div>
                                        </div>

                                        {chartData.length > 0 && (
                                            <div className="mt-5">
                                                <CompareChart
                                                    h={160}
                                                    data={chartData}
                                                    dataKey="date"
                                                    series={[{ name: "attendance", color: "ocean.6" }]}
                                                />
                                            </div>
                                        )}

                                        {detail.attendance.recentClasses.length > 0 && (
                                            <div className="flex flex-col gap-1.5 mt-4">
                                                {detail.attendance.recentClasses.slice(0, 5).map((cls) => (
                                                    <div key={cls.classId} className="flex items-center justify-between">
                                                        <p className="text-xs text-[var(--text-muted)]">
                                                            {cls.subject} - {new Date(cls.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                                                        </p>
                                                        <Badge hex={STATUS_HEX[cls.status] || "#64748B"}>
                                                            {cls.status} · {cls.percentage}%
                                                        </Badge>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="rounded-2xl p-5" style={{ border: `1px solid ${c.border}` }}>
                                        <div className="flex items-center gap-1.5 mb-4">
                                            <CertificateBadge1 size={14} className="text-[var(--text-muted)]" />
                                            <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Exam Performance</p>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4 mb-4">
                                            <div>
                                                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Exams Taken</p>
                                                <p className="text-lg font-bold">{detail.performance.examsTaken}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Average Score</p>
                                                <p className="text-lg font-bold">
                                                    {detail.performance.averageScorePercent !== null ? `${detail.performance.averageScorePercent}%` : "-"}
                                                </p>
                                            </div>
                                        </div>
                                        {detail.performance.recentSubmissions.length > 0 && (
                                            <div className="flex flex-col gap-1.5">
                                                {detail.performance.recentSubmissions.map((sub, i) => (
                                                    <div key={i} className="flex items-center justify-between">
                                                        <p className="text-xs text-[var(--text-muted)]">{sub.examTitle}</p>
                                                        <p className="text-xs font-semibold">
                                                            {sub.score !== null ? `${sub.score}/${sub.maxScore}` : sub.status}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Fixed footer - primary action, always visible, never squeezed by
                            the identity block since it has its own row now. */}
                        <div className="shrink-0 px-8 py-4" style={{ borderTop: `1px solid ${c.border}` }}>
                            <Button
                                size="md"
                                leftSection={<Comment1 size={18} />}
                                onClick={() => { onClose(); router.push(`/chat?newId=${userId}`); }}
                            >
                                Message
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}
