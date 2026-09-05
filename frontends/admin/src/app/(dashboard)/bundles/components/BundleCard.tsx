"use client";
import { Badge, Group, ActionIcon, Text, Tooltip } from "@mantine/core";
import { IconEdit, IconTrash, IconStarFilled, IconUsers, IconPackage, IconDiscount2 } from "@tabler/icons-react";
import type { Bundle, BatchSize } from "../../batches/types";

const TYPE_ACCENT: Record<Bundle["bundleType"], string> = {
    individual: "ocean",
    combo: "grape",
    full: "teal",
    language: "cyan",
};

const TYPE_LABELS: Record<Bundle["bundleType"], string> = {
    individual: "Individual subject",
    combo: "Combo bundle",
    full: "Full academic",
    language: "Language bundle",
};

const SIZE_LABELS: Record<BatchSize, string> = { solo: "Solo", duo: "Duo", squad: "Squad" };
const SIZES: BatchSize[] = ["solo", "duo", "squad"];

export function BundleCard({
    bundle,
    onEdit,
    onDelete,
}: {
    bundle: Bundle;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const accent = TYPE_ACCENT[bundle.bundleType];
    const enabledSizes = SIZES.filter((sz) => sz in bundle.pricingBySize);
    // Always the real, post-discount selling price — the raw pricingBySize is
    // only ever shown as the struck-through compare-at price below.
    const startingPrice = enabledSizes.length
        ? Math.min(...enabledSizes.map((sz) => bundle.effectivePricingBySize[sz]!))
        : bundle.effectiveMonthlyPrice;
    const compareAtPrice = bundle.listPrice || (bundle.discountLabel ? bundle.monthlyPrice : null);
    const isActive = bundle.activeBatchCount > 0;

    return (
        <div
            className="flex flex-col bg-[var(--surface-card)] border border-[var(--border)] p-5 rounded-xl shadow-sm h-full"
            style={{ borderLeft: `4px solid var(--mantine-color-${accent}-6)` }}
        >
            <div className="flex items-start justify-between gap-3 mb-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-base text-[var(--text-primary)] leading-tight">
                            {bundle.name}
                        </p>
                        {bundle.isFeatured && (
                            <Badge size="sm" color="yellow" variant="filled" leftSection={<IconStarFilled size={10} />}>
                                Featured
                            </Badge>
                        )}
                        {bundle.discountLabel && (
                            <Badge size="sm" color="red" variant="filled" leftSection={<IconDiscount2 size={10} />}>
                                {bundle.discountLabel}
                            </Badge>
                        )}
                    </div>
                    <Text size="xs" c="dimmed" mt={2}>
                        {TYPE_LABELS[bundle.bundleType]}
                    </Text>
                    {bundle.description && (
                        <Text size="xs" c="dimmed" mt={4} lineClamp={2}>
                            {bundle.description}
                        </Text>
                    )}
                </div>
                <Group gap={4} wrap="nowrap">
                    <Tooltip label="Edit bundle">
                        <ActionIcon variant="light" color="gray" onClick={onEdit}>
                            <IconEdit size={16} />
                        </ActionIcon>
                    </Tooltip>
                    <Tooltip label="Delete bundle">
                        <ActionIcon variant="light" color="red" onClick={onDelete}>
                            <IconTrash size={16} />
                        </ActionIcon>
                    </Tooltip>
                </Group>
            </div>

            <div className="flex gap-1.5 flex-wrap mb-3">
                {bundle.subjects.map((s) => (
                    <Badge key={s} size="sm" variant="light" color={accent} radius="xl">
                        {s}
                    </Badge>
                ))}
                {bundle.grades.map((g) => (
                    <Badge key={g} size="sm" variant="light" color="cyan" radius="xl">
                        {g}
                    </Badge>
                ))}
            </div>

            {(bundle.boards.length > 0 || bundle.languages.length > 0) && (
                <Text size="xs" c="dimmed" mb="sm">
                    {[...bundle.boards, ...bundle.languages].join(" · ")}
                </Text>
            )}

            <div className="flex items-end justify-between mb-3 mt-auto pt-3" style={{ borderTop: "1px solid var(--border)" }}>
                <div>
                    <Text size="xs" c="dimmed">Starting from</Text>
                    <Group gap={6} align="baseline">
                        <Text size="xl" fw={700} c={accent}>
                            ₹{startingPrice}
                        </Text>
                        <Text size="xs" c="dimmed">/mo</Text>
                        {compareAtPrice && compareAtPrice > startingPrice && (
                            <Text size="xs" c="dimmed" td="line-through">
                                ₹{compareAtPrice}
                            </Text>
                        )}
                    </Group>
                </div>
                <div className="text-right">
                    <Group gap={4} justify="flex-end">
                        <IconUsers size={12} className="text-[var(--text-muted)]" />
                        <Text size="xs" c="dimmed">{bundle.activeBatchCount} active batches</Text>
                    </Group>
                    <Badge size="sm" variant="dot" color={isActive ? "teal" : "gray"} mt={4}>
                        {isActive ? "Active" : "Inactive"}
                    </Badge>
                </div>
            </div>

            {enabledSizes.length > 0 && (
                <Group gap={6}>
                    {enabledSizes.map((sz) => (
                        <Badge key={sz} size="sm" variant="outline" color={accent} radius="xl" leftSection={<IconPackage size={10} />}>
                            {SIZE_LABELS[sz]} · ₹{bundle.effectivePricingBySize[sz]}
                        </Badge>
                    ))}
                </Group>
            )}
        </div>
    );
}
