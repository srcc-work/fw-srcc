"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform, animate as fmAnimate } from "motion/react";
import { ActionIcon, useMantineColorScheme } from "@mantine/core";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import Image from "next/image";
import Logo from "@public/logo.png";

export interface ShowcaseFeature {
    icon: React.ComponentType<{ size?: number; className?: string }>;
    title: string;
    desc: string;
    accent: "ocean" | "cyan" | "teal";
    gradient: string; // tailwind "from-x to-y" gradient classes
    shadowClass: string; // tailwind shadow-color class
}

// Snappy cubic-bezier turn easing — matches the demo's own feel exactly.
const PAGE_TURN_TRANSITION = { duration: 0.68, ease: [0.34, 0.02, 0.22, 1] } as const;

// Synthesizes a page-flip sound via Web Audio — same technique/levels as the
// demo (noise burst, band-pass swept, short gain envelope). No audio asset,
// no new dependency.
function playPageTurnSound() {
    try {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioContextClass) return;
        const ctx = new AudioContextClass();

        const bufferSize = ctx.sampleRate * 0.55;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        const noiseSource = ctx.createBufferSource();
        noiseSource.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(750, ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.5);
        filter.Q.setValueAtTime(2.5, ctx.currentTime);

        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(0.001, ctx.currentTime);
        gainNode.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.08);
        gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

        noiseSource.connect(filter);
        filter.connect(gainNode);
        gainNode.connect(ctx.destination);
        noiseSource.start();
    } catch (err) {
        console.warn("Web Audio API warning:", err);
    }
}

function FloatingParticle({ index }: { index: number }) {
    const size = Math.random() * 4 + 2;
    const startX = Math.random() * 100;
    const delay = Math.random() * 8;
    const duration = Math.random() * 12 + 12;

    return (
        <motion.div
            style={{
                position: "absolute",
                bottom: "-10px",
                left: `${startX}%`,
                width: size,
                height: size,
                borderRadius: "50%",
                backgroundColor: index % 2 === 0 ? "#4F8CFF" : "#836FFF",
                opacity: 0.12,
                pointerEvents: "none",
            }}
            animate={{
                y: ["0px", "-650px"],
                x: ["0px", `${Math.random() * 40 - 20}px`, "0px"],
                opacity: [0.12, 0.25, 0],
            }}
            transition={{ duration, repeat: Infinity, delay, ease: "linear" }}
        />
    );
}

function LeftBrandingPage({ pageBg, borderColor }: { pageBg: string; borderColor: string }) {
    return (
        <div
            className="w-full h-full flex flex-col items-center justify-center p-12 text-center select-none backface-hidden border-r"
            style={{ backgroundColor: pageBg, borderColor }}
        >
            <div className="flex flex-col items-center justify-center space-y-4">
                <motion.div
                    whileHover={{ scale: 1.08, rotate: -3 }}
                    className="w-18 h-18 rounded-2xl p-2.5 flex items-center justify-center shadow-lg"
                    style={{ background: "linear-gradient(135deg, var(--mantine-color-ocean-9), var(--mantine-color-ocean-6))" }}
                >
                    <Image src={Logo} alt="Flextudy Logo" width={48} height={48} className="w-full h-full object-contain" />
                </motion.div>
                <span className="font-sans font-extrabold text-2xl tracking-tight" style={{ color: "var(--mantine-color-text)" }}>
                    Flex<span style={{ color: "var(--mantine-color-ocean-6)" }}>tudy</span>
                </span>
                <div className="h-[2px] w-12" style={{ background: "linear-gradient(to right, transparent, var(--mantine-color-gray-5), transparent)" }} />
                <span className="text-[10px] font-bold tracking-widest uppercase" style={{ color: "var(--mantine-color-dimmed)" }}>
                    Features Guide
                </span>
            </div>
        </div>
    );
}

function PageContent({
    feature,
    pageNum,
    pageBg,
}: {
    feature: ShowcaseFeature;
    pageNum: number;
    pageBg: string;
}) {
    const Icon = feature.icon;
    return (
        <div className="w-full h-full flex flex-col items-center justify-between p-12 text-center select-none backface-hidden" style={{ backgroundColor: pageBg }}>
            <div className="w-full flex justify-between text-[11px] font-bold tracking-widest uppercase font-sans" style={{ color: "var(--mantine-color-dimmed)" }}>
                <span>Flextudy Features</span>
                <span>Page {pageNum}</span>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center space-y-6 max-w-[380px] md:max-w-[450px]">
                <motion.div
                    whileHover={{ scale: 1.08, rotate: 3 }}
                    transition={{ type: "spring", stiffness: 300, damping: 15 }}
                    className={`w-18 h-18 rounded-[20px] flex items-center justify-center text-white bg-gradient-to-br ${feature.gradient} shadow-lg ${feature.shadowClass}`}
                >
                    <Icon size={36} />
                </motion.div>

                <h3
                    className="text-[28px] md:text-[34px] font-black font-sans leading-tight tracking-tight"
                    style={{ color: "var(--mantine-color-text)" }}
                >
                    {feature.title}
                </h3>

                <p className="font-medium text-sm md:text-base leading-relaxed" style={{ color: "var(--mantine-color-dimmed)" }}>
                    {feature.desc}
                </p>
            </div>

            <div className="w-full text-[10px] font-bold uppercase tracking-widest" style={{ color: "var(--mantine-color-dimmed)", opacity: 0.6 }}>
                * * *
            </div>
        </div>
    );
}

function FlippingPage({
    direction,
    frontContent,
    backContent,
    onComplete,
}: {
    direction: "next" | "prev";
    frontContent: React.ReactNode;
    backContent: React.ReactNode;
    onComplete: () => void;
}) {
    const isForward = direction === "next";
    const from = 0;
    const to = isForward ? -180 : 180;
    const range = isForward ? [0, -90, -180] : [0, 90, 180];

    const rotateY = useMotionValue(from);

    const frontShadow = useTransform(rotateY, range, [0, 0.32, 0]);
    const backShadow = useTransform(rotateY, range, [0.32, 0.05, 0]);

    const curlScaleX = useTransform(rotateY, range, [1, 0.9, 1]);
    const curlSkewY = useTransform(rotateY, range, isForward ? [0, -1.5, 0] : [0, 1.5, 0]);
    const lift = useTransform(rotateY, range, [0, -6, 0]);

    useEffect(() => {
        const controls = fmAnimate(rotateY, to, { ...PAGE_TURN_TRANSITION, onComplete });
        return () => controls.stop();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [direction]);

    return (
        <motion.div
            className="absolute top-0 bottom-0 w-[460px] select-none z-20"
            style={{
                left: isForward ? "460px" : "0px",
                transformOrigin: isForward ? "left center" : "right center",
                transformStyle: "preserve-3d",
                rotateY,
                scaleX: curlScaleX,
                skewY: curlSkewY,
                y: lift,
            }}
        >
            <div className="absolute inset-0 backface-hidden z-20">
                {isForward ? frontContent : backContent}
                <motion.div className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: frontShadow }} />
            </div>
            <div className="absolute inset-0 backface-hidden z-10" style={{ transform: "rotateY(180deg)" }}>
                {isForward ? backContent : frontContent}
                <motion.div className="absolute inset-0 bg-black pointer-events-none" style={{ opacity: backShadow }} />
            </div>
        </motion.div>
    );
}

/**
 * Full 3D-hardcover book feature showcase — a faithful port of the demo's
 * own book (hardcover base, spine crease, stacked page piles, corner-tap
 * navigation, page-turn sound), not a simplified flat card. Content/icons
 * are ours; the book chrome and interaction are copied as-is. Rendered
 * desktop-only — FeaturesSection.tsx shows a plain grid below the demo's
 * own 768px mobile breakpoint.
 */
export function FeatureShowcase({ features }: { features: ShowcaseFeature[] }) {
    const { colorScheme } = useMantineColorScheme();
    const isDark = colorScheme === "dark";
    const pageBg = isDark ? "var(--mantine-color-dark-6)" : "#FAF8F3";
    const hardcoverBg = isDark ? "var(--mantine-color-dark-8)" : "#1E293B";
    const hardcoverBorder = isDark ? "var(--mantine-color-dark-4)" : "#334155";
    const pilePrimary = isDark ? "var(--mantine-color-dark-5)" : "#E2DFD8";
    const pileSecondary = isDark ? "var(--mantine-color-dark-4)" : "#EAE8E2";
    const borderColor = isDark ? "var(--mantine-color-dark-4)" : "rgba(203,213,225,0.5)";

    const [isAnimating, setIsAnimating] = useState(false);
    const [direction, setDirection] = useState<"next" | "prev">("next");
    const [currentPage, setCurrentPage] = useState(0); // index 0 to features.length-1
    const [targetPage, setTargetPage] = useState<number | null>(null);
    const [scale, setScale] = useState(1);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const hasCommittedRef = useRef(false);
    const [inView, setInView] = useState(false);
    const sectionRef = useRef<HTMLElement | null>(null);
    // FloatingParticle computes its size/position/timing via Math.random() —
    // fine in the demo (pure client-side Vite, no SSR), but here the server
    // and the client's first render would each roll different random values
    // for the same particle, which React flags as a hydration mismatch.
    // Deferring particles to after mount means the server (and the client's
    // very first render) both render none, and real ones only appear once
    // mounted — a harmless beat, not a mismatch.
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    const lastPage = features.length - 1;

    useEffect(() => {
        if (!sectionRef.current) return;
        const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.15 });
        observer.observe(sectionRef.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const handleResize = () => {
            const width = window.innerWidth;
            if (width < 1024) setScale(0.72);
            else if (width < 1280) setScale(0.85);
            else setScale(1);
        };
        handleResize();
        window.addEventListener("resize", handleResize);
        return () => window.removeEventListener("resize", handleResize);
    }, []);

    const turnPage = (dir: "next" | "prev", target?: number) => {
        if (isAnimating) return;
        const nextIdx = target !== undefined ? target : dir === "next" ? currentPage + 1 : currentPage - 1;
        if (nextIdx < 0 || nextIdx > lastPage) return;

        playPageTurnSound();
        hasCommittedRef.current = false;
        setDirection(dir);
        setTargetPage(nextIdx);
        setIsAnimating(true);
    };

    const handleAnimationComplete = () => {
        if (hasCommittedRef.current) return;
        hasCommittedRef.current = true;
        if (targetPage !== null) setCurrentPage(targetPage);
        setTargetPage(null);
        setIsAnimating(false);
    };

    useEffect(() => {
        if (!inView || isAnimating || currentPage === lastPage) return;
        timerRef.current = setInterval(() => turnPage("next"), 7000);
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inView, isAnimating, currentPage]);

    const resetAutoplay = () => {
        if (!inView) return;
        if (timerRef.current) {
            clearInterval(timerRef.current);
            if (currentPage < lastPage) {
                timerRef.current = setInterval(() => turnPage("next"), 7000);
            }
        }
    };

    const handleManualTurn = (dir: "next" | "prev") => {
        turnPage(dir);
        resetAutoplay();
    };

    const handleDotNavigation = (index: number) => {
        if (isAnimating || index === currentPage) return;
        const dir = index > currentPage ? "next" : "prev";
        turnPage(dir, index);
        resetAutoplay();
    };

    const currentFeature = features[currentPage];
    const nextFeature = targetPage !== null ? features[targetPage] : currentFeature;

    const frontContent =
        direction === "next" ? (
            <PageContent feature={currentFeature} pageNum={currentPage + 1} pageBg={pageBg} />
        ) : (
            <PageContent feature={nextFeature} pageNum={targetPage !== null ? targetPage + 1 : currentPage} pageBg={pageBg} />
        );

    const backContent = <LeftBrandingPage pageBg={pageBg} borderColor={borderColor} />;

    return (
        <section ref={sectionRef} className="relative overflow-visible select-none">
            {mounted && Array.from({ length: 12 }).map((_, i) => (
                <FloatingParticle key={i} index={i} />
            ))}

            <div className="h-[280px] sm:h-[360px] md:h-[460px] lg:h-[620px] flex items-center justify-center overflow-visible relative z-10">
                <motion.div
                    style={{ transform: `scale(${scale})`, transformOrigin: "center center" }}
                    className="relative w-[920px] h-[560px] origin-center shrink-0 overflow-visible"
                >
                    <div className="w-full h-full relative" style={{ perspective: 1800 }}>
                        {/* Hardcover Base (Always Open) */}
                        <div
                            className="absolute inset-[-12px] rounded-[24px] shadow-[0_30px_70px_rgba(15,23,42,0.22)] border-[3.5px] flex select-none"
                            style={{ transform: "rotateX(6deg)", backgroundColor: hardcoverBg, borderColor: hardcoverBorder }}
                        >
                            <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-7 border-x z-10" style={{ backgroundColor: isDark ? "var(--mantine-color-dark-9)" : "#0f172a", borderColor: hardcoverBorder }} />
                            <div className="absolute left-[-12px] right-1/2 top-[-12px] bottom-[-12px] rounded-l-[24px] border-y-[3.5px] border-l-[3.5px]" style={{ backgroundColor: hardcoverBg, borderColor: hardcoverBorder }} />
                            <div className="absolute left-1/2 right-[-12px] top-[-12px] bottom-[-12px] rounded-r-[24px] border-y-[3.5px] border-r-[3.5px]" style={{ backgroundColor: hardcoverBg, borderColor: hardcoverBorder }} />
                        </div>

                        {/* Spine Ribbon Bookmark */}
                        <div
                            className="absolute bottom-[-24px] left-[452px] w-4 h-8 bg-rose-600 rounded-b-sm shadow-md z-0 pointer-events-none"
                            style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%)" }}
                        />

                        {/* Left/right stacked page piles */}
                        <div className="absolute left-[2px] right-[460px] top-[4px] bottom-[4px] rounded-l-[18px] shadow-sm transform translate-x-[-4px] translate-y-[3px]" style={{ backgroundColor: pilePrimary }} />
                        <div className="absolute left-[4px] right-[460px] top-[2px] bottom-[2px] rounded-l-[18px] shadow-sm transform translate-x-[-2px] translate-y-[1px]" style={{ backgroundColor: pileSecondary }} />
                        <div className="absolute left-[460px] right-[2px] top-[4px] bottom-[4px] rounded-r-[18px] shadow-sm transform translate-x-[4px] translate-y-[3px]" style={{ backgroundColor: pilePrimary }} />
                        <div className="absolute left-[460px] right-[4px] top-[2px] bottom-[2px] rounded-r-[18px] shadow-sm transform translate-x-[2px] translate-y-[1px]" style={{ backgroundColor: pileSecondary }} />

                        {/* Crease shadow overlays */}
                        <div className="absolute top-0 bottom-0 left-[410px] w-[50px] bg-gradient-to-r from-transparent to-black/[0.08] z-30 pointer-events-none" />
                        <div className="absolute top-0 bottom-0 left-[460px] w-[50px] bg-gradient-to-r from-black/[0.08] to-transparent z-30 pointer-events-none" />
                        <div className="absolute top-0 bottom-0 left-[459px] w-[2px] z-40 pointer-events-none" style={{ backgroundColor: hardcoverBorder, opacity: 0.8 }} />

                        {/* Open Pages Container */}
                        <div
                            className="absolute inset-0 rounded-[16px] overflow-hidden shadow-[inset_0_0_20px_rgba(0,0,0,0.03)] border select-none z-10"
                            style={{ transform: "rotateX(6deg)", transformStyle: "preserve-3d", borderColor }}
                        >
                            <div className="absolute left-0 top-0 bottom-0 w-[460px] overflow-hidden border-r" style={{ borderColor }}>
                                <LeftBrandingPage pageBg={pageBg} borderColor={borderColor} />
                            </div>

                            <div className="absolute left-[460px] top-0 bottom-0 w-[460px]">
                                <PageContent
                                    feature={isAnimating && direction === "next" ? nextFeature : currentFeature}
                                    pageNum={
                                        isAnimating && direction === "next"
                                            ? ((targetPage !== null ? targetPage : currentPage + 1) % features.length) + 1
                                            : currentPage + 1
                                    }
                                    pageBg={pageBg}
                                />
                            </div>

                            {currentPage > 0 && (
                                <div
                                    onClick={() => handleManualTurn("prev")}
                                    className="absolute left-0 bottom-0 w-16 h-16 cursor-pointer z-50 group/corner select-none"
                                    aria-label="Previous page"
                                >
                                    <div className="absolute left-0 bottom-0 w-0 h-0 border-l-[18px] border-l-slate-300 border-b-[18px] border-b-transparent opacity-40 group-hover/corner:opacity-80 transition-all duration-300" />
                                </div>
                            )}
                            {currentPage < lastPage && (
                                <div
                                    onClick={() => handleManualTurn("next")}
                                    className="absolute right-0 bottom-0 w-16 h-16 cursor-pointer z-50 group/corner select-none"
                                    aria-label="Next page"
                                >
                                    <div className="absolute right-0 bottom-0 w-0 h-0 border-r-[18px] border-r-slate-300 border-b-[18px] border-b-transparent opacity-40 group-hover/corner:opacity-80 transition-all duration-300" />
                                </div>
                            )}
                        </div>

                        {/* Flipping page layer (outside overflow container) */}
                        <div className="absolute inset-0 pointer-events-none z-20" style={{ transform: "rotateX(6deg)", transformStyle: "preserve-3d" }}>
                            <AnimatePresence>
                                {isAnimating && (
                                    <FlippingPage
                                        key={`${currentPage}-${direction}`}
                                        direction={direction}
                                        frontContent={frontContent}
                                        backContent={backContent}
                                        onComplete={handleAnimationComplete}
                                    />
                                )}
                            </AnimatePresence>
                        </div>
                    </div>
                </motion.div>
            </div>

            {/* Navigation Arrow Controls */}
            <div className="flex items-center justify-center gap-6 mt-8 relative z-10">
                <ActionIcon
                    variant="default"
                    radius="xl"
                    size="lg"
                    onClick={() => handleManualTurn("prev")}
                    disabled={isAnimating || currentPage === 0}
                    aria-label="Flip left"
                >
                    <IconChevronLeft size={18} />
                </ActionIcon>

                <div className="flex items-center gap-2">
                    {features.map((_, i) => (
                        <button
                            key={i}
                            onClick={() => handleDotNavigation(i)}
                            aria-label={`Go to page ${i + 1}`}
                            className="transition-all duration-300"
                            style={{
                                width: i === currentPage ? 22 : 8,
                                height: 8,
                                borderRadius: 9999,
                                border: "none",
                                cursor: "pointer",
                                backgroundColor: i === currentPage ? "var(--mantine-color-ocean-6)" : "var(--mantine-color-gray-4)",
                            }}
                        />
                    ))}
                </div>

                <ActionIcon
                    variant="default"
                    radius="xl"
                    size="lg"
                    onClick={() => handleManualTurn("next")}
                    disabled={isAnimating || currentPage === lastPage}
                    aria-label="Flip right"
                >
                    <IconChevronRight size={18} />
                </ActionIcon>
            </div>
        </section>
    );
}
