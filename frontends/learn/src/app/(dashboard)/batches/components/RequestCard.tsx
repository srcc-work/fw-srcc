"use client";
import { Text, Button, Badge, Group, ThemeIcon } from "@mantine/core";
import { IconVideo, IconBooks, IconClock, IconAlertTriangle, IconCircleCheck } from "@tabler/icons-react";
import { StudentRequest } from "./types";

interface RequestCardProps {
  request: StudentRequest;
  onPay: (paymentId: string) => void;
  payingId: string | null;
}

const statusColors: Record<string, string> = {
  pending: "yellow",
  assigned: "teal",
  no_match: "red",
};

function timeAgo(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const days = Math.floor(diffMs / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

export function RequestCard({ request, onPay, payingId }: RequestCardProps) {
  const isPaid = request.payment?.status === "paid";
  const isDemo = request.requestType === "demo";

  return (
    <div className="bg-[var(--surface-card)] border border-[var(--border)] rounded-xl p-5 shadow-sm">
      <Group justify="space-between" align="flex-start" wrap="nowrap" mb="sm">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon size={38} radius="xl" color={isDemo ? "ocean" : "cyan"} variant="light">
            {isDemo ? <IconVideo size={18} /> : <IconBooks size={18} />}
          </ThemeIcon>
          <div>
            <Text fw={700} size="sm" className="text-[var(--text-primary)]">
              {isDemo ? "Demo Request" : "Full Batch Request"}
            </Text>
            <Text size="xs" c="dimmed">
              {request.grade}{request.boardPreferred ? ` · ${request.boardPreferred}` : ""} · {timeAgo(request.createdAt)}
            </Text>
          </div>
        </Group>
        <Badge color={statusColors[request.status] || "gray"} variant="light" radius="xl" size="sm">
          {request.status.replace("_", " ")}
        </Badge>
      </Group>

      {request.subjects.length > 0 && (
        <Group gap={6} mb="sm">
          {request.subjects.map((s) => (
            <Badge key={s} variant="light" color="ocean" size="sm" radius="xl">{s}</Badge>
          ))}
          {request.demoTimeSlot && (
            <Badge variant="outline" color="gray" size="sm" radius="xl">{request.demoTimeSlot}</Badge>
          )}
        </Group>
      )}

      {request.notes && (
        <Text size="xs" mb="sm" fs="italic" c="dimmed">&quot;{request.notes}&quot;</Text>
      )}

      {request.status === "pending" && (
        <Group gap={6} className="text-[var(--text-muted)]">
          <IconClock size={14} />
          <Text size="xs" c="dimmed">Awaiting admin review</Text>
        </Group>
      )}

      {request.status === "no_match" && (
        <Group gap={8} p="sm" wrap="nowrap" className="rounded-lg bg-red-50 dark:bg-red-900/20">
          <IconAlertTriangle size={16} className="text-red-500 shrink-0" />
          <Text size="xs" c="red">No suitable batch found yet - our team will follow up.</Text>
        </Group>
      )}

      {request.assignedBatchId && request.batch && (
        <div className="rounded-lg p-3 bg-teal-50 dark:bg-teal-900/20">
          <Group gap={6} mb={6}>
            <IconCircleCheck size={16} className="text-teal-600 dark:text-teal-400" />
            <Text size="sm" fw={600}>Batch allocated: {request.batch.name}</Text>
          </Group>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mt-3">
            <Badge variant="light" size="md" color={request.payment ? (isPaid ? "teal" : "yellow") : "teal"}>
              {request.payment ? (isPaid ? "Paid" : "Payment pending") : "Free"}
            </Badge>
            {request.payment && !isPaid && (
              <Button
                size="xs"
                color="teal"
                loading={payingId === request.payment.id}
                onClick={() => onPay(request.payment!.id)}
                className="w-full sm:w-auto"
              >
                Pay Now (₹{request.payment.amount})
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
