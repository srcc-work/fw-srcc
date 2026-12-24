"use client";
import useSWR from "swr";
import { useRouter } from "next/navigation";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Comment1, Hat1, CalendarTime, CheckCircle1 } from "@tailgrids/icons";
import { apiFetch } from "@/lib/portal";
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

/** Teacher profile as a right-hand sheet: identity, ruled fact list, then the
 * batches the student shares with this teacher. */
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

    const facts: [string, string][] = detail
        ? [
              ["Qualification", detail.teacher.qualification || "-"],
              ["Experience", detail.teacher.yearsExperience !== null ? `${detail.teacher.yearsExperience} years` : "-"],
              ["Language", detail.teacher.preferredLanguage || "-"],
              ["Location", detail.teacher.location || "-"],
          ]
        : [];

    return (
        <Modal opened={opened} onClose={onClose} title="Teacher profile" size="md" noPadding>
            {(isLoading || !data) && (
                <div className="flex flex-1 items-center justify-center py-16">
                    <span className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-[#11224E] dark:border-slate-700" />
                </div>
            )}

            {!isLoading && data && !data.success && (
                <div className="flex flex-1 items-center justify-center p-6">
                    <p className="text-sm text-slate-500">{data.error || "Couldn't load this teacher's profile."}</p>
                </div>
            )}

            {!isLoading && detail && (
                <>
                    <div className="min-h-0 flex-1 overflow-y-auto">
                        <div className="border-b border-slate-200 px-6 py-6 dark:border-slate-800">
                            <div className="flex items-center gap-4">
                                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#11224E] text-xl font-bold text-white">
                                    {detail.teacher.fullName?.[0]?.toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                    <p className="flex items-center gap-2 text-xl font-bold text-[#11224E] dark:text-white">
                                        <span className="truncate">{detail.teacher.fullName}</span>
                                        {detail.teacher.verified && <CheckCircle1 size={18} className="shrink-0 text-slate-500" />}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">ID {shortId(detail.teacher.id)}</p>
                                </div>
                            </div>
                            {detail.teacher.subjectsTaught.length > 0 && (
                                <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">
                                    Teaches {detail.teacher.subjectsTaught.join(", ")}
                                </p>
                            )}
                            {detail.teacher.bio && <p className="mt-3 text-sm leading-relaxed text-slate-500">{detail.teacher.bio}</p>}
                        </div>

                        <dl className="divide-y divide-slate-100 border-b border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                            {facts.map(([label, value]) => (
                                <div key={label} className="grid grid-cols-[8rem_1fr] gap-4 px-6 py-3">
                                    <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
                                    <dd className="text-sm text-slate-900 dark:text-white">{value}</dd>
                                </div>
                            ))}
                        </dl>

                        <section className="px-6 py-5">
                            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                <Hat1 size={14} /> Your shared batches
                            </h3>
                            {detail.sharedBatches.length === 0 ? (
                                <p className="text-sm text-slate-500">No shared batches found.</p>
                            ) : (
                                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {detail.sharedBatches.map((b) => (
                                        <li key={b.id} className="py-3">
                                            <p className="text-sm font-semibold text-slate-900 dark:text-white">
                                                {b.subject} <span className="font-normal text-slate-500">- {b.grade}</span>
                                            </p>
                                            <p className="text-xs text-slate-500">{b.name}</p>
                                            <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                                                <CalendarTime size={13} /> {scheduleSummary(b.availability)}
                                            </p>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </div>

                    <div className="shrink-0 border-t border-slate-200 px-6 py-4 dark:border-slate-800">
                        <Button
                            leftSection={<Comment1 size={16} />}
                            onClick={() => {
                                onClose();
                                router.push(`/chat?newId=${userId}`);
                            }}
                        >
                            Message
                        </Button>
                    </div>
                </>
            )}
        </Modal>
    );
}
