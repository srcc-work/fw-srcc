"use client";
import { useScreen } from "@/hooks/useScreen";
import { useState } from "react";
import useSWR from "swr";
import { Plus, ClockThree } from "@tailgrids/icons";
import { Button } from "@/components/ui/Button";
import { Chip, COUNSELLING_STATUS_TONE } from "@/components/ui/Chip";
import { Select } from "@/components/ui/FormFields";
import { ManagementTable, type ManagementTableColumn } from "@/components/ManagementTable";
import { apiFetch } from "@/lib/portal";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";
import { SessionTypeModal, type SessionType } from "./SessionTypeModal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface Booking {
    id: string;
    sessionTypeName: string;
    applicantName: string;
    applicantEmail: string;
    scheduledAt: string;
    status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
    feeAmount: number;
    paymentStatus: string;
    adminNotes: string | null;
}

export function CounsellingPanel({ token, highlightId }: { token: string; highlightId?: string }) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    const { data: typesData, mutate: mutateTypes } = useSWR(token ? ["/admin/counselling-session-types", token] : null, swrFetcher);
    const sessionTypes: SessionType[] = typesData?.sessionTypes || [];
    const { data: bookingsData, mutate: mutateBookings } = useSWR(token ? ["/admin/counselling-bookings", token] : null, swrFetcher);
    const bookings: Booking[] = bookingsData?.bookings || [];

    const [typeForm, setTypeForm] = useScreen<SessionType | "new" | null>("session-type", null, (id) => sessionTypes.find((t) => t.id === id));

    const updateBookingStatus = async (id: string, status: Booking["status"]) => {
        await apiFetch(`/admin/counselling-bookings/${id}`, token, { method: "PATCH", body: JSON.stringify({ status }) });
        mutateBookings();
    };

    const bookingColumns: ManagementTableColumn<Booking>[] = [
        {
            key: "applicant",
            label: "Applicant",
            render: (b) => (
                <div>
                    <p className="text-sm font-semibold truncate">{b.applicantName}</p>
                    <p className="text-xs truncate" style={{ color: c.textMuted }}>{b.applicantEmail}</p>
                </div>
            ),
        },
        { key: "sessionType", label: "Session", render: (b) => b.sessionTypeName },
        { key: "scheduledAt", label: "Scheduled", render: (b) => new Date(b.scheduledAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) },
        {
            key: "fee",
            label: "Fee",
            render: (b) => (b.feeAmount > 0 ? `₹${b.feeAmount.toLocaleString("en-IN")} · ${b.paymentStatus}` : "Free"),
        },
        { key: "status", label: "Status", render: (b) => <Chip tone={COUNSELLING_STATUS_TONE[b.status] ?? "neutral"}>{b.status}</Chip> },
        {
            key: "actions",
            label: "",
            render: (b) => (
                <div className="flex justify-end">
                    {b.status === "SCHEDULED" ? (
                        <Select
                            value={null}
                            placeholder="Update..."
                            onChange={(v) => v && updateBookingStatus(b.id, v as Booking["status"])}
                            data={[{ value: "COMPLETED", label: "Mark completed" }, { value: "CANCELLED", label: "Cancel" }]}
                            style={{ width: 150 }}
                        />
                    ) : null}
                </div>
            ),
        },
    ];

    return (
        <div className="flex flex-col gap-8">
            <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between flex-wrap gap-3">
                    <p className="font-semibold" style={{ color: c.textPrimary }}>Session types</p>
                    <Button size="sm" leftSection={<Plus size={15} />} onClick={() => setTypeForm("new")}>
                        New session type
                    </Button>
                </div>
                {sessionTypes.length === 0 ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>No session types yet - create one so applicants can book career counselling.</p>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {sessionTypes.map((st) => (
                            <button
                                key={st.id}
                                onClick={() => setTypeForm(st)}
                                className="text-left rounded-2xl border p-4 hover:border-[#11224E]/30 transition-colors"
                                style={{ borderColor: c.border, backgroundColor: c.surface }}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-semibold" style={{ color: c.textPrimary }}>{st.name}</p>
                                    <Chip tone={st.active ? "success" : "neutral"}>{st.active ? "Active" : "Inactive"}</Chip>
                                </div>
                                <p className="text-xs mt-1 inline-flex items-center gap-1" style={{ color: c.textMuted }}>
                                    <ClockThree size={12} /> {st.durationMinutes} min · {st.feeAmount > 0 ? `₹${st.feeAmount}` : "Free"}
                                </p>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            <div className="flex flex-col gap-3">
                <p className="font-semibold" style={{ color: c.textPrimary }}>Bookings</p>
                <ManagementTable
                    rows={bookings}
                    columns={bookingColumns}
                    getId={(b) => b.id}
                    getSearchText={(b) => `${b.applicantName} ${b.applicantEmail} ${b.sessionTypeName}`}
                    searchPlaceholder="Search by applicant or session..."
                    emptyMessage="No counselling bookings yet."
                    highlightId={highlightId}
                />
            </div>

            <SessionTypeModal
                sessionType={typeForm === "new" ? null : typeForm}
                opened={!!typeForm}
                token={token}
                onClose={() => setTypeForm(null)}
                onSaved={mutateTypes}
            />
        </div>
    );
}
