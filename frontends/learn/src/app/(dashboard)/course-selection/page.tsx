"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import useSWR from "swr";
import {
    SegmentedControl,
    Text,
    Title,
    Badge,
    Button,
    Group,
    Stack,
    SimpleGrid,
    Loader,
    Center,
    Select,
    ActionIcon,
    ThemeIcon,
    TextInput,
    Divider,
} from "@mantine/core";
import {
    IconStar,
    IconCheck,
    IconArrowLeft,
    IconX,
    IconLock,
    IconBooks,
    IconLanguage,
    IconStack2,
    IconBook,
    IconSparkles,
    IconTicket,
    IconShoppingCart,
    IconShieldCheck,
    IconCalendarPlus,
    IconTrophy,
    IconGift,
    IconDiscount2,
    IconMinus,
} from "@tabler/icons-react";
import { notifications } from "@mantine/notifications";
import { motion } from "motion/react";
import { apiFetch } from "@/lib/portal";
import { useStudent } from "@/modules/student/StudentContext";
import { PageTransition, getClassStatus } from "@/modules/student/components";
import { PageShell } from "@/components/PageShell";
import { RequestModal } from "../batches/components/RequestModal";
import { ApiErrorState } from "@/components/ApiErrorState";
import { CheckoutDetailsModal, CheckoutBundleStep, ConfirmedProfile } from "./components/CheckoutDetailsModal";

type BatchSize = "solo" | "duo" | "squad";
type BundleType = "individual" | "combo" | "full" | "language";

interface Bundle {
    id: string;
    name: string;
    description?: string | null;
    subjects: string[];
    grades: string[];
    boards: string[];
    languages: string[];
    monthlyPrice: number;
    bundleType: BundleType;
    isFeatured: boolean;
    listPrice: number | null;
    pricingBySize: Partial<Record<BatchSize, number>>;
    alreadyRequested: boolean;
    subjectConflict: boolean;
    discountType: "percent" | "flat" | null;
    discountValue: number | null;
    discountLabel: string | null;
}

interface AvailableDemo {
    id: string;
    subjects: string[];
    grade: string;
    createdAt: string;
}

// Server-computed "Flex Value Points" recommendation — see
// bundleControllers.buildFlexValueRecommendations for the scoring algorithm.
// isVirtual === true means this isn't a real purchasable bundle: it's a
// synthesized multi-subject pack that decomposes into real individual bundles
// (virtualComponentBundleIds) when added to cart, priced at the honest sum of
// those individual bundles (no fabricated discount).
interface Recommendation {
    id: string | null;
    isVirtual: boolean;
    name: string;
    subjects: string[];
    grades: string[];
    boards: string[];
    languages: string[];
    bundleType: BundleType;
    monthlyPrice: number;
    pricingBySize: Partial<Record<BatchSize, number>>;
    listPrice: number | null;
    discountLabel: string | null;
    isFeatured: boolean;
    coveredDemoSubjects: string[];
    bonusSubjects: string[];
    coverageRatio: number;
    flexValuePoints: number;
    valueMultiplier: number;
    individualEquivalentBySize: Partial<Record<BatchSize, number>>;
    savingsAmount: number;
    savingsPct: number;
    virtualComponentBundleIds: string[] | null;
}

const SIZE_OPTIONS: { label: string; value: BatchSize }[] = [
    { label: "Solo (1:1)", value: "solo" },
    { label: "Duo (1:2)", value: "duo" },
    { label: "Squad (1:4)", value: "squad" },
];

const SIZE_SHORT: Record<BatchSize, string> = { solo: "Solo", duo: "Duo", squad: "Squad" };

// Same four categories as before — rendered as stacked sections (one category
// below another) instead of a tab switcher, so everything is visible on one
// scroll instead of hidden behind a toggle.
const BUNDLE_TYPE_SECTIONS: { type: BundleType; title: string; icon: typeof IconBooks; accent: string }[] = [
    { type: "full", title: "Full Academic", icon: IconBooks, accent: "ocean" },
    { type: "language", title: "Language", icon: IconLanguage, accent: "cyan" },
    { type: "combo", title: "Bundle Plans", icon: IconStack2, accent: "grape" },
    { type: "individual", title: "Individual Subjects", icon: IconBook, accent: "teal" },
];

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

function scoreBundle(b: Bundle, demoSubjects: string[]): number {
    const overlap = b.subjects.filter((s) => demoSubjects.includes(s)).length;
    return overlap * 10 + (b.bundleType === "full" ? 3 : 0);
}

function BundleCard({
    bundle,
    size,
    recommended,
    selected,
    cartConflict,
    accent,
    onSizeChange,
    onToggle,
}: {
    bundle: Bundle;
    size: BatchSize;
    recommended: boolean;
    selected: boolean;
    cartConflict: boolean;
    accent: string;
    onSizeChange: (size: BatchSize) => void;
    onToggle: () => void;
}) {
    const price = bundle.pricingBySize[size];
    const offered = price !== undefined;
    const disabled = !offered || bundle.alreadyRequested || bundle.subjectConflict || cartConflict;

    const disabledReason = bundle.alreadyRequested
        ? "Already requested"
        : bundle.subjectConflict
          ? "Subject already covered"
          : cartConflict
            ? "Conflicts with your cart"
            : !offered
              ? "Not offered for this size"
              : null;

    const availableSizes = SIZE_OPTIONS.filter((o) => bundle.pricingBySize[o.value] !== undefined);
    // Individual-subject bundle names already say the subject ("Physics — 10th
    // Grade") — repeating a subject badge under that is pure noise. Combo/full/
    // language bundles genuinely benefit from listing what's included.
    const showSubjectBadges = bundle.bundleType !== "individual";
    const metaLine = [...bundle.grades, ...bundle.boards, ...bundle.languages].join(" · ");

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="relative flex flex-col h-full rounded-2xl overflow-hidden bg-[var(--surface-card)] border transition-all hover:shadow-lg hover:-translate-y-0.5"
            style={{
                borderColor: selected ? `var(--mantine-color-${accent}-6)` : "var(--border)",
                borderWidth: selected ? 2 : 1,
                opacity: disabled && !selected ? 0.6 : 1,
            }}
        >
            {bundle.discountLabel && (
                <Badge
                    color="red"
                    variant="filled"
                    size="sm"
                    radius="xl"
                    leftSection={<IconDiscount2 size={12} />}
                    className="absolute top-3 right-3 z-10 shadow-sm"
                >
                    {bundle.discountLabel}
                </Badge>
            )}
            <div className="flex-1 flex flex-col p-6 min-h-0">
                <Group justify="space-between" align="flex-start" wrap="nowrap" gap={10}>
                    <Group gap={12} wrap="nowrap" align="flex-start">
                        <ThemeIcon size={44} radius="xl" variant="light" color={accent} className="shrink-0">
                            <IconBook size={21} />
                        </ThemeIcon>
                        <div className="min-w-0">
                            <Text fw={700} size="lg" className="text-[var(--text-primary)]">
                                {bundle.name}
                            </Text>
                            {metaLine && (
                                <Text size="xs" c="dimmed" mt={2}>
                                    {metaLine}
                                </Text>
                            )}
                        </div>
                    </Group>
                    {selected && (
                        <ThemeIcon radius="xl" size={24} color={accent} variant="filled" className="shrink-0">
                            <IconCheck size={14} />
                        </ThemeIcon>
                    )}
                </Group>

                {(bundle.isFeatured || (recommended && !bundle.alreadyRequested)) && (
                    <Group gap={6} mt={10}>
                        {bundle.isFeatured && (
                            <Badge color="yellow" variant="light" size="sm" leftSection={<IconStar size={11} />}>
                                Featured
                            </Badge>
                        )}
                        {recommended && !bundle.alreadyRequested && (
                            <Badge color={accent} variant="light" size="sm">
                                Recommended
                            </Badge>
                        )}
                    </Group>
                )}

                {bundle.description && (
                    <Text size="sm" c="dimmed" mt={10} lineClamp={4}>
                        {bundle.description}
                    </Text>
                )}

                {showSubjectBadges && bundle.subjects.length > 0 && (
                    <Group gap={6} mt={10}>
                        {bundle.subjects.map((s) => (
                            <Badge key={s} size="md" variant="light" color={accent} radius="xl">
                                {s}
                            </Badge>
                        ))}
                    </Group>
                )}

                <div className="mt-auto pt-4">
                    <Group align="baseline" gap={8}>
                        {offered ? (
                            <>
                                <Text size="xl" fw={800} className="text-[var(--text-primary)]">
                                    ₹{price}
                                </Text>
                                <Text size="xs" c="dimmed">
                                    /month
                                </Text>
                                {bundle.listPrice && bundle.listPrice > price! && (
                                    <>
                                        <Text size="sm" c="dimmed" td="line-through">
                                            ₹{bundle.listPrice}
                                        </Text>
                                        <Badge color="teal" variant="light" size="xs" radius="xl">
                                            Save ₹{bundle.listPrice - price!}
                                        </Badge>
                                    </>
                                )}
                            </>
                        ) : (
                            <Text size="sm" c="dimmed">
                                Not offered for this batch size
                            </Text>
                        )}
                    </Group>

                    {availableSizes.length > 1 ? (
                        <SegmentedControl
                            fullWidth
                            size="xs"
                            mt="sm"
                            color={accent}
                            value={size}
                            onChange={(v) => onSizeChange(v as BatchSize)}
                            data={availableSizes.map((o) => ({
                                value: o.value,
                                label: `${SIZE_SHORT[o.value]} · ₹${bundle.pricingBySize[o.value]}`,
                            }))}
                        />
                    ) : (
                        <Text size="xs" c="dimmed" mt="sm">
                            {SIZE_SHORT[size]} batch only
                        </Text>
                    )}

                    {disabledReason && !selected && (
                        <Badge color="gray" variant="light" size="sm" radius="xl" mt="sm" leftSection={<IconLock size={11} />}>
                            {disabledReason}
                        </Badge>
                    )}
                </div>
            </div>

            <Button
                fullWidth
                radius={0}
                size="sm"
                variant={selected ? "filled" : "light"}
                color={selected ? accent : accent}
                disabled={disabled && !selected}
                onClick={onToggle}
                leftSection={selected ? <IconCheck size={15} /> : undefined}
                className="shrink-0"
            >
                {selected ? "Added to cart" : "Add to cart"}
            </Button>
        </motion.div>
    );
}

function RecommendedBundleCard({
    rec,
    size,
    selected,
    onAdd,
}: {
    rec: Recommendation;
    size: BatchSize;
    selected: boolean;
    onAdd: () => void;
}) {
    // Virtual packs always offer all 3 sizes (built fresh from individual bundle
    // pricing for every size); a real recommended bundle might not — falling back
    // to monthlyPrice here would silently show a different size's price than the
    // one actually selected, so this is tracked explicitly instead.
    const offered = rec.pricingBySize[size] !== undefined;
    const price = rec.pricingBySize[size] ?? rec.monthlyPrice;
    const individualEquivalent = rec.individualEquivalentBySize[size] ?? price;
    const liveMultiplier = price > 0 ? Math.round((individualEquivalent / price) * 100) / 100 : 1;
    const liveSavings = Math.max(0, individualEquivalent - price);

    return (
        <motion.div
            layout
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="relative flex flex-col h-full rounded-2xl overflow-hidden bg-[var(--surface-card)] border-2 transition-all hover:shadow-lg hover:-translate-y-0.5"
            style={{ borderColor: selected ? "var(--mantine-color-yellow-6)" : "var(--mantine-color-yellow-4)" }}
        >
            <div className="flex items-center justify-between gap-2 px-4 py-2" style={{ background: "linear-gradient(135deg, var(--mantine-color-yellow-6), var(--mantine-color-orange-6))" }}>
                <Group gap={6}>
                    <IconTrophy size={15} color="white" />
                    <Text size="xs" fw={800} c="white">
                        {rec.flexValuePoints} Flex Value Points
                    </Text>
                </Group>
                {rec.discountLabel && (
                    <Badge color="dark" variant="filled" size="xs" radius="xl" leftSection={<IconDiscount2 size={10} />}>
                        {rec.discountLabel}
                    </Badge>
                )}
            </div>

            <div className="flex-1 flex flex-col p-6 min-h-0">
                <Group justify="space-between" align="flex-start" wrap="nowrap" gap={8}>
                    <div className="min-w-0">
                        <Text fw={700} size="lg" className="text-[var(--text-primary)]">
                            {rec.name}
                        </Text>
                        {rec.isVirtual && (
                            <Text size="xs" c="dimmed" mt={2}>
                                Suggested pack - same price as adding these individually
                            </Text>
                        )}
                    </div>
                    {selected && (
                        <ThemeIcon radius="xl" size={24} color="yellow" variant="filled" className="shrink-0">
                            <IconCheck size={14} />
                        </ThemeIcon>
                    )}
                </Group>

                <Group gap={6} mt={10}>
                    {rec.coveredDemoSubjects.map((s) => (
                        <Badge key={s} size="sm" variant="light" color="ocean" radius="xl" leftSection={<IconCheck size={11} />}>
                            {s}
                        </Badge>
                    ))}
                    {rec.bonusSubjects.map((s) => (
                        <Badge key={s} size="sm" variant="light" color="grape" radius="xl" leftSection={<IconGift size={11} />}>
                            {s}
                        </Badge>
                    ))}
                </Group>

                <div className="mt-auto pt-4">
                    {offered ? (
                        <>
                            <Group align="baseline" gap={8}>
                                <Text size="xl" fw={800} className="text-[var(--text-primary)]">
                                    ₹{price}
                                </Text>
                                <Text size="xs" c="dimmed">
                                    /month
                                </Text>
                                {individualEquivalent > price && (
                                    <Text size="sm" c="dimmed" td="line-through">
                                        ₹{individualEquivalent}
                                    </Text>
                                )}
                            </Group>
                            {liveMultiplier > 1.05 ? (
                                <Text size="xs" fw={600} c="teal" mt={4}>
                                    {liveMultiplier}x more value than buying separately - save ₹{liveSavings}
                                </Text>
                            ) : (
                                <Text size="xs" fw={600} c="dimmed" mt={4}>
                                    Covers all {rec.coveredDemoSubjects.length} of your demo subjects
                                    {rec.bonusSubjects.length > 0 ? ` + ${rec.bonusSubjects.length} bonus` : ""}
                                </Text>
                            )}
                        </>
                    ) : (
                        <Badge color="gray" variant="light" size="sm" radius="xl" leftSection={<IconLock size={11} />}>
                            Not offered for this batch size
                        </Badge>
                    )}
                </div>
            </div>

            <Button
                fullWidth
                radius={0}
                size="sm"
                variant={selected ? "filled" : "light"}
                color="yellow"
                disabled={selected || !offered}
                onClick={onAdd}
                leftSection={selected ? <IconCheck size={15} /> : <IconTrophy size={15} />}
                className="shrink-0"
            >
                {selected ? "Added to cart" : rec.isVirtual ? `Add pack (${rec.subjects.length} subjects)` : "Add to cart"}
            </Button>
        </motion.div>
    );
}

interface CartEntry {
    bundle: Bundle;
    size: BatchSize;
}

interface AppliedPromo {
    code: string;
    discountType: "percent" | "flat";
    discountValue: number;
    discount: number;
}

function CartPanel({
    cart,
    onSizeChange,
    onRemove,
    onCheckout,
    checkingOut,
    promoInput,
    onPromoInputChange,
    onApplyPromo,
    applyingPromo,
    appliedPromo,
    onRemovePromo,
}: {
    cart: CartEntry[];
    onSizeChange: (bundleId: string, size: BatchSize) => void;
    onRemove: (bundleId: string) => void;
    onCheckout: () => void;
    checkingOut: boolean;

    promoInput: string;
    onPromoInputChange: (v: string) => void;
    onApplyPromo: () => void;
    applyingPromo: boolean;
    appliedPromo: AppliedPromo | null;
    onRemovePromo: () => void;
}) {
    const [isCollapsed, setIsCollapsed] = useState(true);
    const subtotal = cart.reduce((sum, c) => sum + (c.bundle.pricingBySize[c.size] ?? 0), 0);
    const discount = appliedPromo ? Math.min(appliedPromo.discount, subtotal) : 0;
    const total = Math.max(0, subtotal - discount);

    return (
        <>
            {isCollapsed && (
                <div className="fixed bottom-6 right-6 z-50 lg:hidden">
                    <Button
                        size="lg"
                        radius="xl"
                        color="ocean"
                        leftSection={<IconShoppingCart size={20} />}
                        onClick={() => setIsCollapsed(false)}
                        className="shadow-2xl hover:scale-105 transition-all duration-200 border border-white/20"
                    >
                        Cart {cart.length > 0 ? `(${cart.length}) • ₹${total}/mo` : ""}
                    </Button>
                </div>
            )}
            <div
                className={`rounded-2xl border bg-white/95 dark:bg-slate-900/95 lg:bg-[var(--surface-card)] backdrop-blur-md lg:backdrop-blur-none p-5 shadow-2xl lg:shadow-none flex-col lg:sticky lg:top-6 lg:bottom-auto lg:right-auto lg:left-auto lg:z-10 lg:resize-none lg:overflow-visible lg:max-w-none lg:w-full lg:max-h-none ${
                    isCollapsed
                        ? "hidden lg:flex"
                        : "flex fixed bottom-4 right-4 z-50 w-[calc(100vw-32px)] max-w-[380px] min-w-[280px] max-h-[75vh] min-h-[200px] overflow-auto resize"
                }`}
                style={{ borderColor: "var(--border)" }}
            >
                <Group justify="space-between" mb="md">
                    <Group gap={8}>
                        <ThemeIcon variant="light" color="ocean" radius="xl">
                            <IconShoppingCart size={16} />
                        </ThemeIcon>
                        <Text fw={700} size="lg" className="text-[var(--text-primary)]">
                            Your Cart
                        </Text>
                        {cart.length > 0 && (
                            <Badge variant="light" color="gray" circle>
                                {cart.length}
                            </Badge>
                        )}
                    </Group>
                    <div className="lg:hidden">
                        <ActionIcon variant="subtle" color="gray" onClick={() => setIsCollapsed(true)} title="Minimize cart">
                            <IconMinus size={18} />
                        </ActionIcon>
                    </div>
                </Group>

                {cart.length === 0 ? (
                    <Text size="sm" c="dimmed" py="xl" ta="center">
                        Your cart is empty - add a plan below to get started.
                    </Text>
                ) : (
                    <>
                        <Stack gap="sm" mb="md">
                            {cart.map(({ bundle, size }) => {
                                const price = bundle.pricingBySize[size] ?? 0;
                                const availableSizes = SIZE_OPTIONS.filter((o) => bundle.pricingBySize[o.value] !== undefined);
                                return (
                                <div
                                    key={bundle.id}
                                    className="rounded-xl border p-3"
                                    style={{ borderColor: "var(--border)" }}
                                >
                                    <Group justify="space-between" wrap="nowrap" align="flex-start" gap="xs">
                                        <Text size="sm" fw={600} lineClamp={2} className="text-[var(--text-primary)]">
                                            {bundle.name}
                                        </Text>
                                        <ActionIcon size="sm" variant="subtle" color="red" onClick={() => onRemove(bundle.id)}>
                                            <IconX size={14} />
                                        </ActionIcon>
                                    </Group>
                                    <Group justify="space-between" align="center" mt={8} gap="xs" wrap="nowrap">
                                        {availableSizes.length > 1 ? (
                                            <Select
                                                size="xs"
                                                w={130}
                                                data={availableSizes}
                                                value={size}
                                                onChange={(v) => v && onSizeChange(bundle.id, v as BatchSize)}
                                                allowDeselect={false}
                                            />
                                        ) : (
                                            <Text size="xs" c="dimmed">
                                                {SIZE_SHORT[size]}
                                            </Text>
                                        )}
                                        <Text size="sm" fw={700} className="text-[var(--text-primary)]">
                                            ₹{price}/mo
                                        </Text>
                                    </Group>
                                </div>
                            );
                        })}
                    </Stack>

                    <Divider mb="md" />

                    <Stack gap={6} mb="sm">
                        <Text size="xs" fw={600} c="dimmed" tt="uppercase">
                            Promo code
                        </Text>
                        {appliedPromo ? (
                            <Group justify="space-between" p={8} className="rounded-lg" style={{ background: "var(--mantine-color-teal-light)" }}>
                                <Group gap={6}>
                                    <IconTicket size={14} />
                                    <Text size="sm" fw={700}>
                                        {appliedPromo.code}
                                    </Text>
                                    <Text size="xs" c="dimmed">
                                        {appliedPromo.discountType === "percent"
                                            ? `${appliedPromo.discountValue}% off`
                                            : `₹${appliedPromo.discountValue} off`}
                                    </Text>
                                </Group>
                                <ActionIcon size="sm" variant="subtle" color="red" onClick={onRemovePromo}>
                                    <IconX size={14} />
                                </ActionIcon>
                            </Group>
                        ) : (
                            <Group gap={6} wrap="nowrap">
                                <TextInput
                                    size="sm"
                                    placeholder="Enter code"
                                    value={promoInput}
                                    onChange={(e) => onPromoInputChange(e.currentTarget.value.toUpperCase())}
                                    leftSection={<IconTicket size={14} />}
                                    style={{ flex: 1 }}
                                />
                                <Button size="sm" variant="light" loading={applyingPromo} disabled={!promoInput.trim()} onClick={onApplyPromo}>
                                    Apply
                                </Button>
                            </Group>
                        )}
                    </Stack>

                    <Divider mb="sm" />

                    <Stack gap={6} mb="md">
                        <Group justify="space-between">
                            <Text size="sm" c="dimmed">
                                Subtotal
                            </Text>
                            <Text size="sm" fw={600} className="text-[var(--text-primary)]">
                                ₹{subtotal}
                            </Text>
                        </Group>
                        {discount > 0 && (
                            <Group justify="space-between">
                                <Text size="sm" c="teal">
                                    Discount
                                </Text>
                                <Text size="sm" fw={600} c="teal">
                                    −₹{discount}
                                </Text>
                            </Group>
                        )}
                        <Group gap={6}>
                            <IconShieldCheck size={13} className="text-[var(--text-muted)]" />
                            <Text size="xs" c="dimmed">
                                Price shown is inclusive of all taxes
                            </Text>
                        </Group>
                        <Divider />
                        <Group justify="space-between">
                            <Text fw={700} className="text-[var(--text-primary)]">
                                Total / month
                            </Text>
                            <Text size="xl" fw={800} className="text-[var(--text-primary)]">
                                ₹{total}
                            </Text>
                        </Group>
                    </Stack>

                    <Button size="md" color="ocean" fullWidth loading={checkingOut} onClick={onCheckout}>
                        {checkingOut ? "Opening payment window..." : "Checkout"}
                    </Button>
                    <Text size="xs" c="dimmed" ta="center" mt={8}>
                        A secure Razorpay payment window will open - no need to leave this page.
                    </Text>
                </>
            )}
        </div>
        </>
    );
}

export default function CourseSelectionPage() {
    const { session, trialStatus, refreshData, classes, onJoin } = useStudent();
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const isUpgradeMode = searchParams.get("mode") === "upgrade";
    const demoRequestIdParam = searchParams.get("demoRequestId");

    const [defaultSize, setDefaultSize] = useState<BatchSize>("solo");
    const [demoModalOpen, setDemoModalOpen] = useState(false);
    const [cart, setCart] = useState<Map<string, CartEntry>>(new Map());
    const [checkingOut, setCheckingOut] = useState(false);
    const [detailsModalOpened, setDetailsModalOpened] = useState(false);
    const [promoInput, setPromoInput] = useState("");
    const [applyingPromo, setApplyingPromo] = useState(false);
    const [appliedPromo, setAppliedPromo] = useState<AppliedPromo | null>(null);

    const dataUrl = `/student/course-selection/data${demoRequestIdParam ? `?demoRequestId=${demoRequestIdParam}` : ""}`;
    const { error,  data, isLoading, mutate } = useSWR(
        session?.access_token ? [dataUrl, session.access_token] : null,
        swrFetcher,
        { dedupingInterval: 10_000 },
    );

    const demoSubjects: string[] = data?.demoSubjects || [];
    const bundles: Bundle[] = data?.bundles || [];
    const recommendations: Recommendation[] = data?.recommendations || [];
    const availableDemos: AvailableDemo[] = data?.availableDemos || [];
    const selectedDemoId: string | null = data?.selectedDemoId || null;

    // Preselects the individual bundles matching whichever demo the student is
    // shopping for, so they land on a cart that already reflects what they
    // actually asked for instead of an empty one. Only resets the cart when
    // selectedDemoId itself changes (including the very first real value on
    // load) — not on every SWR revalidation — so it never stomps on cart edits
    // the student makes within the same demo context. Switching to a DIFFERENT
    // demo via the picker deliberately starts the cart over, since mixing
    // bundles picked for two different demo contexts would be confusing.
    const prevDemoIdRef = useRef<string | null | undefined>(undefined);
    useEffect(() => {
        if (!data || bundles.length === 0) return;
        if (prevDemoIdRef.current === selectedDemoId) return;
        const isFirstRun = prevDemoIdRef.current === undefined;
        prevDemoIdRef.current = selectedDemoId;

        // "All" (or any context with no specific demo) intentionally preselects
        // nothing — the student is browsing the full catalog, not shopping for
        // one demo's subjects, so starting from an empty cart is correct here
        // rather than leaving over whatever a previously-selected demo added.
        const preselected = new Map<string, CartEntry>();
        for (const subject of demoSubjects) {
            const match = bundles.find(
                (b) =>
                    b.bundleType === "individual" &&
                    b.subjects.length === 1 &&
                    b.subjects[0] === subject &&
                    !b.alreadyRequested &&
                    !b.subjectConflict,
            );
            if (match) preselected.set(match.id, { bundle: match, size: defaultSize });
        }
        setCart(preselected);
        if (!isFirstRun) {
            notifications.show({
                title: "Cart updated",
                message:
                    demoSubjects.length > 0
                        ? "Switched to your other demo's subjects."
                        : "Showing the full catalog - your cart has been cleared.",
                color: "blue",
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedDemoId, data]);

    // Show every bundle available for this grade — the demo's subjects only
    // drive which one gets recommended/preselected (see recommendedId and the
    // cart-preselection effect below), not which bundles are visible at all.
    const visibleBundles = bundles;

    const updateDemoParam = (id: string) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set("demoRequestId", id);
        router.replace(`${pathname}?${params.toString()}`);
    };

    const cartSubjects = useMemo(() => {
        const s = new Set<string>();
        for (const entry of cart.values()) entry.bundle.subjects.forEach((subj) => s.add(subj));
        return s;
    }, [cart]);

    const recommendedId = useMemo(() => {
        const candidates = visibleBundles.filter((b) => !b.alreadyRequested && !b.subjectConflict);
        const featured = candidates.find((b) => b.isFeatured && b.subjects.some((s) => demoSubjects.includes(s)));
        if (featured) return featured.id;
        let best: Bundle | null = null;
        let bestScore = 0;
        for (const b of candidates) {
            const score = scoreBundle(b, demoSubjects);
            if (score > bestScore) {
                bestScore = score;
                best = b;
            }
        }
        return bestScore > 0 ? best?.id : null;
    }, [visibleBundles, demoSubjects]);

    // Every category with at least one bundle to show, stacked one below
    // another on the page — no tab switcher hiding the rest.
    const sectionsWithBundles = useMemo(
        () =>
            BUNDLE_TYPE_SECTIONS.map((section) => ({
                ...section,
                bundles: visibleBundles.filter((b) => b.bundleType === section.type),
            })).filter((section) => section.bundles.length > 0),
        [visibleBundles],
    );

    // Adding a multi-subject bundle discards any individually-selected bundle
    // already in the cart whose subject this one now covers — otherwise the
    // student would end up paying for the same subject twice, once alone and
    // once inside the new bundle (this is what makes selecting a Recommended
    // pack automatically replace the demo-preselected individual courses it
    // subsumes, per the same rule for any combo/full/language bundle).
    const toggleCart = (bundle: Bundle) => {
        setCart((prev) => {
            const next = new Map(prev);
            if (next.has(bundle.id)) {
                next.delete(bundle.id);
                return next;
            }
            if (bundle.bundleType !== "individual") {
                for (const [id, entry] of next) {
                    if (
                        entry.bundle.bundleType === "individual" &&
                        bundle.subjects.some((s) => entry.bundle.subjects.includes(s))
                    ) {
                        next.delete(id);
                    }
                }
            }
            next.set(bundle.id, { bundle, size: defaultSize });
            return next;
        });
    };

    // Virtual recommendation packs have no real bundleId of their own — "adding"
    // one just adds each of its real component individual bundles (skipping
    // ones already in the cart, or whose subject is already covered by
    // something else in the cart) so it decomposes into a normal, checkout-
    // compatible cart exactly like picking each subject separately would.
    const addVirtualPackToCart = (rec: Recommendation) => {
        if (!rec.virtualComponentBundleIds?.length) return;
        setCart((prev) => {
            const next = new Map(prev);
            for (const bundleId of rec.virtualComponentBundleIds!) {
                if (next.has(bundleId)) continue;
                const match = bundles.find((b) => b.id === bundleId);
                if (!match) continue;
                if (match.subjects.some((s) => cartSubjects.has(s))) continue;
                next.set(match.id, { bundle: match, size: defaultSize });
            }
            return next;
        });
    };

    const cartSubtotal = Array.from(cart.values()).reduce((sum, c) => sum + (c.bundle.pricingBySize[c.size] ?? 0), 0);

    const handleApplyPromo = async () => {
        if (!session?.access_token || !promoInput.trim()) return;
        setApplyingPromo(true);
        try {
            const res = await apiFetch("/student/course-selection/preview-promo", session.access_token, {
                method: "POST",
                body: JSON.stringify({ code: promoInput.trim(), cartTotal: cartSubtotal }),
            });
            if (!res.success) throw new Error(res.error || "Invalid promo code");
            setAppliedPromo({ code: res.promo.code, discountType: res.promo.discountType, discountValue: res.promo.discountValue, discount: res.discount });
            notifications.show({ title: "Promo applied", message: `${res.promo.code} - you saved ₹${res.discount}.`, color: "teal" });
        } catch (err: any) {
            notifications.show({ title: "Couldn't apply code", message: err.message, color: "red" });
        } finally {
            setApplyingPromo(false);
        }
    };

    // Lazily injects Razorpay's Checkout.js — the embedded in-page modal SDK, as
    // opposed to the old Payment Links flow which redirected to a separate hosted
    // page (rendered mobile-oriented even on desktop, and took the student off
    // course-selection entirely). Cached on window so a second checkout attempt
    // doesn't re-fetch the script.
    const loadRazorpayScript = (): Promise<boolean> => {
        return new Promise((resolve) => {
            if ((window as any).Razorpay) {
                resolve(true);
                return;
            }
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });
    };

    // Clicking Checkout no longer goes straight to Razorpay — it first opens the
    // per-bundle details wizard (preferred time slot + "are your details still
    // correct") below. Only once every step there is confirmed does the actual
    // handleCheckout call fire.
    const openCheckoutDetails = () => {
        if (cart.size === 0) return;
        setDetailsModalOpened(true);
    };

    const checkoutSteps: CheckoutBundleStep[] = Array.from(cart.values()).map(({ bundle, size }) => ({
        bundleId: bundle.id,
        name: bundle.name,
        subjects: bundle.subjects,
        grade: bundle.grades[0] || "",
        size,
        price: bundle.pricingBySize[size] ?? 0,
    }));

    // Sends bundleId + batchSizePreference + the preferred time slot collected per
    // bundle, plus the confirmed profile snapshot, alongside promoCode — the server
    // resolves real prices itself (and re-checks eligibility) and creates a Razorpay
    // Order. Nothing is enrolled, and the profile edit isn't applied, until the
    // modal's handler callback verifies the payment actually went through (POST
    // .../verify-payment) — see checkoutSessions.profileJson.
    const handleCheckout = async (timeSlots: Record<string, string>, profile: ConfirmedProfile) => {
        if (!session?.access_token || cart.size === 0) return;
        setCheckingOut(true);
        try {
            const items = Array.from(cart.values()).map((c) => ({
                bundleId: c.bundle.id,
                batchSizePreference: c.size,
                preferredTimeSlot: timeSlots[c.bundle.id] || undefined,
            }));
            const res = await apiFetch("/student/course-selection/checkout", session.access_token, {
                method: "POST",
                body: JSON.stringify({ items, promoCode: appliedPromo?.code, profile }),
            });
            if (!res.success) throw new Error(res.error || "Could not start checkout");
            setDetailsModalOpened(false);

            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded || !(window as any).Razorpay) {
                throw new Error("Couldn't load the payment window. Check your connection and try again.");
            }

            const razorpay = new (window as any).Razorpay({
                key: res.keyId,
                amount: res.amount,
                currency: res.currency,
                name: "Flextudy",
                description: res.description,
                order_id: res.orderId,
                prefill: res.customer,
                theme: { color: "#0369A1" },
                handler: async (response: any) => {
                    try {
                        const verifyRes = await apiFetch("/student/course-selection/verify-payment", session.access_token, {
                            method: "POST",
                            body: JSON.stringify({
                                checkoutSessionId: res.checkoutSessionId,
                                razorpay_payment_id: response.razorpay_payment_id,
                                razorpay_order_id: response.razorpay_order_id,
                                razorpay_signature: response.razorpay_signature,
                            }),
                        });
                        if (!verifyRes.success) throw new Error(verifyRes.error || "Payment verification failed");
                        notifications.show({ title: "Payment successful", message: "You're enrolled! Taking you to your schedule.", color: "teal" });
                        setCart(new Map());
                        if (verifyRes.results?.[0]?.batchId) {
                            router.push(`/schedule?batchId=${verifyRes.results[0].batchId}`);
                        } else {
                            router.push("/schedule");
                        }
                    } catch (err: any) {
                        notifications.show({ title: "Payment verification failed", message: err.message, color: "red" });
                    } finally {
                        setCheckingOut(false);
                    }
                },
                modal: {
                    // User closed the popup without paying — not an error, just reset.
                    ondismiss: () => setCheckingOut(false),
                },
            });
            razorpay.on("payment.failed", (response: any) => {
                notifications.show({
                    title: "Payment failed",
                    message: response?.error?.description || "Your payment could not be completed.",
                    color: "red",
                });
                setCheckingOut(false);
            });
            razorpay.open();
        } catch (err: any) {
            notifications.show({ title: "Checkout failed", message: err.message, color: "red" });
            setCheckingOut(false);
        }
    };

    const demosRemaining = trialStatus ? trialStatus.demoTrialLimit - trialStatus.demoTrialsUsed : 0;

    if (error) {
        return (
            <div className="flex-1 w-full h-full min-h-[400px] flex items-center justify-center p-6">
                <ApiErrorState onRetry={() => mutate()} />
            </div>
        );
    }

    return (
        <PageTransition>
            <PageShell
                title={isUpgradeMode ? "Upgrade Your Course" : "Choose Your Course"}
                icon={<IconSparkles size={20} />}
                leftActions={
                    isUpgradeMode ? (
                        <Button
                            size="xs"
                            variant="light"
                            color="gray"
                            leftSection={<IconArrowLeft size={14} />}
                            onClick={() => router.push("/")}
                        >
                            Back
                        </Button>
                    ) : undefined
                }
                actions={
                    <>
                        {availableDemos.length > 0 && (
                            <Select
                                size="xs"
                                radius="md"
                                placeholder="Shopping for demo"
                                data={[
                                    { value: "all", label: "All - browse everything" },
                                    ...availableDemos.map((d) => ({
                                        value: d.id,
                                        label: `${d.subjects.join(", ")} (${d.grade})`,
                                    })),
                                ]}
                                value={selectedDemoId}
                                onChange={(v) => v && updateDemoParam(v)}
                                w={240}
                                allowDeselect={false}
                            />
                        )}
                        <SegmentedControl
                            size="xs"
                            data={SIZE_OPTIONS}
                            value={defaultSize}
                            onChange={(v) => setDefaultSize(v as BatchSize)}
                        />
                    </>
                }
            >
                <div className="p-6 pb-10 max-w-[1400px] mx-auto w-full">
                    {!isUpgradeMode && trialStatus?.locked && (
                        <div className="flex items-start gap-4 p-5 rounded-2xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-900/20 mb-6">
                            <ThemeIcon size={44} radius="md" color="red" variant="light">
                                <IconLock size={22} />
                            </ThemeIcon>
                            <Stack gap={10} style={{ flex: 1 }}>
                                <Stack gap={2}>
                                    <Title order={4} className="text-[var(--text-primary)]">
                                        {trialStatus.demoTrialsUsed >= trialStatus.demoTrialLimit
                                            ? "Your Free Trial Has Ended"
                                            : "Your Demo Class Has Ended"}
                                    </Title>
                                    <Text size="sm" c="dimmed">
                                        {trialStatus.demoTrialsUsed >= trialStatus.demoTrialLimit
                                            ? `You've used all ${trialStatus.demoTrialLimit} of your free demo classes. Enroll in a bundle below to keep attending live classes, accessing recordings, and taking exercises.`
                                            : `You've attended ${trialStatus.demoTrialsUsed} of ${trialStatus.demoTrialLimit} free demo classes. Enroll below to keep learning without interruption - or use one of your remaining ${demosRemaining} free demo${demosRemaining === 1 ? "" : "s"}.`}
                                    </Text>
                                </Stack>
                                {demosRemaining > 0 && (
                                    <Button
                                        size="xs"
                                        variant="light"
                                        color="red"
                                        leftSection={<IconCalendarPlus size={14} />}
                                        onClick={() => setDemoModalOpen(true)}
                                        style={{ alignSelf: "flex-start" }}
                                    >
                                        Book another free demo ({demosRemaining} left)
                                    </Button>
                                )}
                            </Stack>
                        </div>
                    )}

                    {trialStatus?.locked && (() => {
                        const now = Date.now();
                        const upcoming = (classes || []).filter((c: any) => {
                            const s = getClassStatus(c, now);
                            return s === "CURRENT" || s === "SCHEDULED";
                        });
                        if (upcoming.length === 0) return null;
                        return (
                            <div className="rounded-2xl p-5 border border-[var(--border)] bg-[var(--surface-card)] mb-6">
                                <Text size="sm" fw={600} className="mb-3">
                                    Your upcoming classes
                                </Text>
                                <Stack gap={8}>
                                    {upcoming.map((c: any) => {
                                        const status = getClassStatus(c, now);
                                        const isLive = status === "CURRENT";
                                        return (
                                            <div
                                                key={c.id}
                                                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border)]"
                                            >
                                                <div className="min-w-0">
                                                    <Text size="sm" fw={500} className="truncate">
                                                        {c.subject ? `${c.subject} - ${c.title}` : c.title}
                                                    </Text>
                                                    <Text size="xs" c="dimmed">
                                                        {c.teacherName ? `${c.teacherName} · ` : ""}
                                                        {new Date(c.scheduledFor).toLocaleString([], {
                                                            weekday: "short",
                                                            day: "2-digit",
                                                            month: "short",
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        })}
                                                    </Text>
                                                </div>
                                                {isLive ? (
                                                    <Button size="xs" color="red" onClick={() => onJoin(c.id)}>
                                                        Join now
                                                    </Button>
                                                ) : (
                                                    <Badge size="sm" variant="light" color="gray">
                                                        Scheduled
                                                    </Badge>
                                                )}
                                            </div>
                                        );
                                    })}
                                </Stack>
                            </div>
                        );
                    })()}

                    {isLoading && (
                        <Center py={80}>
                            <Loader color="blue" />
                        </Center>
                    )}

                    {!isLoading && visibleBundles.length === 0 && (
                        <div className="rounded-2xl p-8 bg-[var(--surface-card)] border border-[var(--border)] text-center">
                            <Text c="dimmed" py="xl">
                                No courses available for your grade yet - check back soon or contact support.
                            </Text>
                        </div>
                    )}

                    {!isLoading && sectionsWithBundles.length > 0 && (
                        <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
                            {/* Every category stacked one below another, not behind a tab
                                switcher — the whole catalog is visible on one scroll. */}
                            <Stack gap="xl">
                                {recommendations.length === 0 && selectedDemoId !== "all" && demoSubjects.length > 0 && (
                                    <div
                                        className="rounded-2xl p-4 border flex items-center gap-3"
                                        style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-card)" }}
                                    >
                                        <ThemeIcon variant="light" color="gray" radius="xl" size={36}>
                                            <IconTrophy size={16} />
                                        </ThemeIcon>
                                        <Text size="sm" c="dimmed">
                                            No bundle recommendations yet for {demoSubjects.join(", ")} - there
                                            aren't any combo/full/language bundles set up for this grade to
                                            compare against. Pick the individual subjects below, or check back
                                            once more bundle options are added.
                                        </Text>
                                    </div>
                                )}
                                {recommendations.length > 0 && (
                                    <div>
                                        <Group gap={8} mb="md">
                                            <ThemeIcon variant="light" color="yellow" radius="xl" size={30}>
                                                <IconTrophy size={16} />
                                            </ThemeIcon>
                                            <Title order={4} className="text-[var(--text-primary)]">
                                                Recommended for You
                                            </Title>
                                            <Badge size="sm" variant="light" color="gray" circle>
                                                {recommendations.length}
                                            </Badge>
                                        </Group>
                                        <Text size="xs" c="dimmed" mb="md">
                                            Ranked by Flex Value Points - how well each pack covers your demo
                                            subjects and how much you'd save vs. buying them separately.
                                        </Text>
                                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
                                            {recommendations.map((rec) => {
                                                const selected = rec.isVirtual
                                                    ? !!rec.virtualComponentBundleIds?.length &&
                                                      rec.virtualComponentBundleIds.every((id) => cart.has(id))
                                                    : cart.has(rec.id!);
                                                return (
                                                    <RecommendedBundleCard
                                                        key={rec.id ?? rec.name}
                                                        rec={rec}
                                                        size={defaultSize}
                                                        selected={selected}
                                                        onAdd={() => {
                                                            if (rec.isVirtual) {
                                                                addVirtualPackToCart(rec);
                                                            } else {
                                                                const match = bundles.find((b) => b.id === rec.id);
                                                                if (match) toggleCart(match);
                                                            }
                                                        }}
                                                    />
                                                );
                                            })}
                                        </SimpleGrid>
                                    </div>
                                )}
                                {sectionsWithBundles.map((section) => (
                                    <div key={section.type}>
                                        <Group gap={8} mb="md">
                                            <ThemeIcon variant="light" color={section.accent} radius="xl" size={30}>
                                                <section.icon size={16} />
                                            </ThemeIcon>
                                            <Title order={4} className="text-[var(--text-primary)]">
                                                {section.title}
                                            </Title>
                                            <Badge size="sm" variant="light" color="gray" circle>
                                                {section.bundles.length}
                                            </Badge>
                                        </Group>
                                        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
                                            {section.bundles.map((b) => {
                                                const selected = cart.has(b.id);
                                                const cartConflict = !selected && b.subjects.some((s) => cartSubjects.has(s));
                                                const size = cart.get(b.id)?.size ?? defaultSize;
                                                return (
                                                    <BundleCard
                                                        key={b.id}
                                                        bundle={b}
                                                        size={size}
                                                        recommended={b.id === recommendedId}
                                                        selected={selected}
                                                        cartConflict={cartConflict}
                                                        accent={section.accent}
                                                        onSizeChange={(newSize) =>
                                                            setCart((prev) => {
                                                                const next = new Map(prev);
                                                                if (next.has(b.id)) next.set(b.id, { bundle: b, size: newSize });
                                                                return next;
                                                            })
                                                        }
                                                        onToggle={() => toggleCart(b)}
                                                    />
                                                );
                                            })}
                                        </SimpleGrid>
                                    </div>
                                ))}
                            </Stack>

                            <CartPanel
                                cart={Array.from(cart.values())}
                                onSizeChange={(bundleId, size) =>
                                    setCart((prev) => {
                                        const next = new Map(prev);
                                        const entry = next.get(bundleId);
                                        if (entry) next.set(bundleId, { ...entry, size });
                                        return next;
                                    })
                                }
                                onRemove={(bundleId) =>
                                    setCart((prev) => {
                                        const next = new Map(prev);
                                        next.delete(bundleId);
                                        return next;
                                    })
                                }
                                onCheckout={openCheckoutDetails}
                                checkingOut={checkingOut}
                                promoInput={promoInput}
                                onPromoInputChange={setPromoInput}
                                onApplyPromo={handleApplyPromo}
                                applyingPromo={applyingPromo}
                                appliedPromo={appliedPromo}
                                onRemovePromo={() => {
                                    setAppliedPromo(null);
                                    setPromoInput("");
                                }}
                            />
                        </div>
                    )}
                </div>

                {/* Opened in place rather than navigating to /batches — a locked
                    student is confined to this page by the dashboard layout's
                    redirect guard, so routing away here would bounce straight
                    back before the modal could ever be used. */}
                <RequestModal
                    opened={demoModalOpen}
                    onClose={() => setDemoModalOpen(false)}
                    onCreated={() => {
                        setDemoModalOpen(false);
                        refreshData();
                        mutate();
                    }}
                />

                <CheckoutDetailsModal
                    opened={detailsModalOpened}
                    onClose={() => setDetailsModalOpened(false)}
                    steps={checkoutSteps}
                    token={session?.access_token || ""}
                    onConfirm={handleCheckout}
                    submitting={checkingOut}
                />
            </PageShell>
        </PageTransition>
    );
}
