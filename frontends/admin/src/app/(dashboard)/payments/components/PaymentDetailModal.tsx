"use client";
import useSWR from "swr";
import { Modal, Text, Badge, Group, Loader, Stack, Divider, CopyButton, ActionIcon, Tooltip } from "@mantine/core";
import { IconCopy, IconCheck, IconCloudOff } from "@tabler/icons-react";
import { apiFetch } from "@/lib/portal";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface PaymentDetailModalProps {
    token: string;
    paymentId: string;
    studentName: string;
    batchName: string;
    onClose: () => void;
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
    return (
        <Group justify="space-between" wrap="nowrap" gap="md">
            <Text size="sm" c="dimmed">{label}</Text>
            <Text size="sm" fw={500} ff={mono ? "monospace" : undefined} ta="right" style={{ wordBreak: "break-all" }}>
                {value}
            </Text>
        </Group>
    );
}

function CopyableRow({ label, value }: { label: string; value: string }) {
    return (
        <Group justify="space-between" wrap="nowrap" gap="md">
            <Text size="sm" c="dimmed">{label}</Text>
            <Group gap={4} wrap="nowrap">
                <Text size="sm" fw={500} ff="monospace">{value}</Text>
                <CopyButton value={value} timeout={1500}>
                    {({ copied, copy }) => (
                        <Tooltip label={copied ? "Copied" : "Copy"}>
                            <ActionIcon size="xs" variant="light" color={copied ? "teal" : "gray"} onClick={copy}>
                                {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                            </ActionIcon>
                        </Tooltip>
                    )}
                </CopyButton>
            </Group>
        </Group>
    );
}

// Everything here except payment/order id is fetched live from Razorpay on
// open (see getAdminPaymentRazorpayDetails) - we only ever persist the two
// ids locally, never method/bank/card/fee details.
export default function PaymentDetailModal({ token, paymentId, studentName, batchName, onClose }: PaymentDetailModalProps) {
    const { data, isLoading } = useSWR(
        [`/admin/payments/${paymentId}/razorpay-details`, token],
        swrFetcher,
    );

    const d = data?.details;

    return (
        <Modal opened onClose={onClose} title={`${studentName} — ${batchName}`} size="md">
            {isLoading ? (
                <Group justify="center" py="xl"><Loader size="sm" /></Group>
            ) : !data?.success ? (
                <Stack align="center" gap={4} py="xl">
                    <IconCloudOff size={28} stroke={1.5} color="var(--mantine-color-gray-5)" />
                    <Text size="sm" fw={500} ta="center">Couldn't reach the payment gateway</Text>
                    <Text size="xs" c="dimmed" ta="center" maw={320}>
                        {data?.error || "The request to the payment gateway failed. Try again in a moment."}
                    </Text>
                </Stack>
            ) : data.gatewayUnavailable ? (
                <Stack gap="xs">
                    <Group justify="center" gap={6} py="xs">
                        <IconCloudOff size={22} stroke={1.5} color="var(--mantine-color-gray-5)" />
                        <Text size="sm" fw={500}>Live gateway details unavailable</Text>
                    </Group>
                    <Text size="xs" c="dimmed" ta="center">
                        This payment isn't recognized by the currently connected gateway account — most likely it was recorded under a different or since-rotated API key. Showing what's saved on our side instead.
                    </Text>

                    <Divider label="On record" labelPosition="left" mt="sm" />
                    <CopyableRow label="Payment ID" value={data.fallback.id} />
                    {data.fallback.orderId && <CopyableRow label="Order ID" value={data.fallback.orderId} />}
                    <Row label="Amount" value={`₹${data.fallback.amount.toLocaleString("en-IN")}`} />
                    <Group justify="space-between" wrap="nowrap" gap="md">
                        <Text size="sm" c="dimmed">Status</Text>
                        <Badge size="sm" variant="light">{data.fallback.status}</Badge>
                    </Group>
                    <Row label="Created" value={new Date(data.fallback.createdAt).toLocaleString()} />
                    {data.fallback.paidAt && <Row label="Paid at" value={new Date(data.fallback.paidAt).toLocaleString()} />}
                </Stack>
            ) : (
                <Stack gap="xs">
                    <Group justify="space-between">
                        <Badge color={data.testMode ? "orange" : "teal"} variant="light">
                            {data.testMode ? "TEST MODE" : "LIVE MODE"}
                        </Badge>
                        {d && (
                            <Badge color={d.captured ? "teal" : "red"} variant="light">
                                {d.status}
                            </Badge>
                        )}
                    </Group>

                    {!data.hasRazorpayPayment ? (
                        <Text size="sm" c="dimmed" py="md" ta="center">
                            No Razorpay payment has been made for this record yet (still pending/never attempted).
                        </Text>
                    ) : (
                        <>
                            <Divider label="Razorpay identifiers" labelPosition="left" mt="sm" />
                            <CopyableRow label="Payment ID" value={d.id} />
                            <Row label="Amount" value={`₹${d.amount.toLocaleString("en-IN")}`} />
                            {d.amountRefunded > 0 && <Row label="Refunded" value={`₹${d.amountRefunded.toLocaleString("en-IN")}`} />}
                            <Row label="Paid at" value={new Date(d.createdAt).toLocaleString()} />

                            <Divider label="Payment method" labelPosition="left" mt="sm" />
                            <Row label="Method" value={d.method ? d.method.toUpperCase() : "-"} />
                            {d.vpa && <Row label="UPI ID" value={d.vpa} mono />}
                            {d.bank && <Row label="Bank" value={d.bank} />}
                            {d.wallet && <Row label="Wallet" value={d.wallet} />}
                            {d.card && (
                                <>
                                    <Row label="Card" value={`${d.card.network} •••• ${d.card.last4}`} />
                                    <Row label="Card type" value={`${d.card.type}${d.card.issuer ? ` · ${d.card.issuer}` : ""}`} />
                                </>
                            )}

                            <Divider label="Collected by Razorpay" labelPosition="left" mt="sm" />
                            <Row label="Email" value={d.email || "-"} />
                            <Row label="Contact" value={d.contact || "-"} />

                            {(d.fee != null || d.tax != null) && (
                                <>
                                    <Divider label="Fees" labelPosition="left" mt="sm" />
                                    {d.fee != null && <Row label="Razorpay fee" value={`₹${d.fee.toLocaleString("en-IN")}`} />}
                                    {d.tax != null && <Row label="Tax (GST)" value={`₹${d.tax.toLocaleString("en-IN")}`} />}
                                </>
                            )}

                            {d.errorCode && (
                                <>
                                    <Divider label="Error" labelPosition="left" mt="sm" />
                                    <Text size="xs" c="red">{d.errorCode}: {d.errorDescription}</Text>
                                </>
                            )}
                        </>
                    )}
                </Stack>
            )}
        </Modal>
    );
}
