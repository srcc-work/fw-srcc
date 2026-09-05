"use client";
import useSWR from "swr";
import { Table, Badge, Text, Loader, Center } from "@mantine/core";
import { apiFetch } from "@/lib/portal";
import { ApiErrorState } from "@/components/ApiErrorState";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PaymentRow {
    id: string;
    amount: number;
    status: "pending" | "paid" | "failed" | "refunded";
    batchName: string;
    subject: string;
    grade: string;
    razorpayPaymentId: string | null;
    createdAt: string;
    paidAt: string | null;
}

const STATUS_COLORS: Record<PaymentRow["status"], string> = {
    paid: "teal",
    pending: "yellow",
    failed: "red",
    refunded: "gray",
};

export function PaymentHistorySection({ token }: { token?: string }) {
    const { mutate,  error,  data, isLoading } = useSWR(token ? ["/student/payments/history", token] : null, swrFetcher);
    const payments: PaymentRow[] = data?.payments || [];

                                if (error) {
                                    return (
                                        <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                                            <ApiErrorState onRetry={() => mutate()} />
                                        </div>
                                    );
                                }

    return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm p-6 sm:p-8">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Payment History</h3>
            <p className="text-sm text-slate-500 mb-6">Every payment recorded against your enrollments, newest first.</p>

            {isLoading && (
                <Center py="xl">
                    <Loader size="sm" color="blue" />
                </Center>
            )}

            {!isLoading && payments.length === 0 && (
                <Text size="sm" c="dimmed" ta="center" py="xl">
                    No payments yet - enroll in a course from Course Selection to see it here.
                </Text>
            )}

            {!isLoading && payments.length > 0 && (
                <div className="overflow-x-auto">
                    <Table verticalSpacing="sm" horizontalSpacing="md">
                        <Table.Thead>
                            <Table.Tr>
                                <Table.Th>Course</Table.Th>
                                <Table.Th>Amount</Table.Th>
                                <Table.Th>Status</Table.Th>
                                <Table.Th>Date</Table.Th>
                                <Table.Th>Reference</Table.Th>
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {payments.map((p) => (
                                <Table.Tr key={p.id}>
                                    <Table.Td>
                                        <Text size="sm" fw={600} className="text-slate-900 dark:text-white">
                                            {p.subject} {p.grade && `- ${p.grade}`}
                                        </Text>
                                        <Text size="xs" c="dimmed">
                                            {p.batchName}
                                        </Text>
                                    </Table.Td>
                                    <Table.Td>
                                        <Text size="sm" fw={700} className="text-slate-900 dark:text-white">
                                            ₹{p.amount}
                                        </Text>
                                    </Table.Td>
                                    <Table.Td>
                                        <Badge variant="light" color={STATUS_COLORS[p.status]} size="sm">
                                            {p.status}
                                        </Badge>
                                    </Table.Td>
                                    <Table.Td>
                                        <Text size="sm">
                                            {new Date(p.paidAt || p.createdAt).toLocaleDateString(undefined, {
                                                year: "numeric",
                                                month: "short",
                                                day: "numeric",
                                            })}
                                        </Text>
                                    </Table.Td>
                                    <Table.Td>
                                        <Text size="xs" c="dimmed" style={{ fontFamily: "monospace" }}>
                                            {p.razorpayPaymentId || "-"}
                                        </Text>
                                    </Table.Td>
                                </Table.Tr>
                            ))}
                        </Table.Tbody>
                    </Table>
                </div>
            )}
        </div>
    );
}
