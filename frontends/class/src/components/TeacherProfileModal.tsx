"use client";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Comment1, Hat1, CalendarTime, CheckCircle1 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { shortId } from "@/lib/shortId";
import { ApiErrorState } from "@/components/ApiErrorState";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface TeacherDetailResponse {
    teacher: {
        id: string;
        fullName: string;
        location: string | null;
        preferredLanguage: string | null;
        qualification: string | null;
        yearsExperience: number | null;
        subjectsTaught: string[];
        bio: string | null;
        verified: boolean;
    };
    sharedBatches: {
        id: string;
        name: string;
        subject: string;
        grade: string;
        availability: Record<string, { enabled: boolean; slots?: { from: string; to: string }[]; from?: string; to?: string }>;
    }[];
}

function InfoField({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-bold uppercase mb-0.5 text-[var(--text-muted)]">{label}</p>
            <p className="text-sm font-medium">{value}</p>
        </div>
    );
}

function Badge({ children, hex, variant = "light" }: { children: React.ReactNode; hex: string; variant?: "light" | "outline" }) {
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

function scheduleSummary(availability: TeacherDetailResponse["sharedBatches"][number]["availability"]): string {
    const activeDays = Object.entries(availability || {}).filter(([, v]) => v?.enabled);
    if (activeDays.length === 0) return "Flexible timing";
    return activeDays
        .map(([day, v]) => {
            const slots = v.slots || (v.from && v.to ? [{ from: v.from, to: v.to }] : []);
            const slotStr = slots.map((s) => `${s.from}-${s.to}`).join(", ");
            return `${day.substring(0, 3)} ${slotStr}`;
        })
        .join(" · ");
}

export function TeacherProfileModal({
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

    const { mutate, error, data, isLoading } = useSWR(
        opened && userId && token ? [`/student/teachers/${userId}`, token] : null,
        swrFetcher,
    );
    const detail: TeacherDetailResponse | null = data?.success ? data : null;

    if (error) {
        return (
            <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                <ApiErrorState onRetry={() => mutate()} />
            </div>
        );
    }

    if (!opened) return null;

    return (
        <Modal opened={opened} onClose={onClose} size="100%" noPadding>
            <div style={{ height: "88vh", display: "flex", flexDirection: "column" }}>
                {(isLoading || !data) && (
                    <div className="flex-1 flex items-center justify-center">
                        <span className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-[#11224E] animate-spin inline-block" />
                    </div>
                )}

                {!isLoading && data && !data.success && (
                    <div className="flex-1 flex items-center justify-center">
                        <p className="text-sm text-[var(--text-muted)]">{data.error || "Couldn't load this teacher's profile."}</p>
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
                                    {detail.teacher.fullName?.[0]?.toUpperCase()}
                                </div>
                                <div style={{ minWidth: 0, flex: 1 }}>
                                    <div className="flex items-center gap-2">
                                        <p className="font-extrabold text-xl truncate">{detail.teacher.fullName}</p>
                                        {detail.teacher.verified && (
                                            <CheckCircle1 size={20} className="text-teal-600 dark:text-teal-400 shrink-0" />
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                        <Badge hex="#64748B" variant="outline">ID {shortId(detail.teacher.id)}</Badge>
                                        {detail.teacher.subjectsTaught.map((s) => (
                                            <Badge key={s} hex={colors.primary}>{s}</Badge>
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
                                        <p className="text-xs font-bold uppercase mb-3 text-[var(--text-muted)]">Academic Profile</p>
                                        <div className="flex flex-col gap-3">
                                            <InfoField label="Qualification" value={detail.teacher.qualification || "-"} />
                                            <InfoField
                                                label="Experience"
                                                value={detail.teacher.yearsExperience !== null ? `${detail.teacher.yearsExperience} years` : "-"}
                                            />
                                            <InfoField label="Preferred Language" value={detail.teacher.preferredLanguage || "-"} />
                                            <InfoField label="Location" value={detail.teacher.location || "-"} />
                                        </div>
                                    </div>

                                    {detail.teacher.bio && (
                                        <div className="rounded-2xl p-4" style={{ border: `1px solid ${c.border}` }}>
                                            <p className="text-xs font-bold uppercase mb-3 text-[var(--text-muted)]">Bio</p>
                                            <p className="text-sm">{detail.teacher.bio}</p>
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-2xl p-5" style={{ border: `1px solid ${c.border}` }}>
                                    <div className="flex items-center gap-1.5 mb-4">
                                        <Hat1 size={14} className="text-[var(--text-muted)]" />
                                        <p className="text-xs font-bold uppercase text-[var(--text-muted)]">Your Shared Batches</p>
                                    </div>
                                    <div className="flex flex-col gap-4">
                                        {detail.sharedBatches.map((b) => (
                                            <div key={b.id} className="rounded-lg p-3" style={{ backgroundColor: "var(--surface)" }}>
                                                <div className="flex items-center justify-between flex-nowrap">
                                                    <div>
                                                        <p className="text-sm font-semibold">{b.subject} - {b.grade}</p>
                                                        <p className="text-xs text-[var(--text-muted)]">{b.name}</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-1.5 mt-2">
                                                    <CalendarTime size={13} className="text-[var(--text-muted)]" />
                                                    <p className="text-xs text-[var(--text-muted)]">{scheduleSummary(b.availability)}</p>
                                                </div>
                                            </div>
                                        ))}
                                        {detail.sharedBatches.length === 0 && (
                                            <p className="text-sm text-[var(--text-muted)]">No shared batches found.</p>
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
