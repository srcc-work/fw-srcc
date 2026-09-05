"use client";

import { motion } from "motion/react";
import {
    IconSchool,
    IconBook,
    IconPencil,
    IconBulb,
    IconWorld,
    IconTrophy,
    IconRocket,
    IconTarget,
    IconStar,
    IconCircle,
    IconPlus,
    IconSparkles,
    IconAtom,
    IconPlanet,
} from "@tabler/icons-react";
import Image from "next/image";

const Logo = require("@public/logo.png");

const mainIcons = [
    {
        Icon: IconSchool,
        color: "text-indigo-500 dark:text-indigo-400",
        size: 45,
        radius: 180,
        angle: 0,
        delay: 0.1,
        shape: "rounded-2xl",
        rot: 12,
        entrance: "spiral",
    },
    {
        Icon: IconBook,
        color: "text-sky-500 dark:text-sky-400",
        size: 55,
        radius: 230,
        angle: 51,
        delay: 0.3,
        shape: "rounded-[2rem]",
        rot: -8,
        entrance: "drift",
    },
    {
        Icon: IconBulb,
        color: "text-emerald-500 dark:text-emerald-400",
        size: 35,
        radius: 160,
        angle: 102,
        delay: 0.5,
        shape: "rounded-full",
        rot: 25,
        entrance: "spring",
    },
    {
        Icon: IconPencil,
        color: "text-rose-500 dark:text-rose-400",
        size: 40,
        radius: 210,
        angle: 153,
        delay: 0.2,
        shape: "rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md",
        rot: -15,
        entrance: "fadeDrop",
    },
    {
        Icon: IconRocket,
        color: "text-fuchsia-500 dark:text-fuchsia-400",
        size: 35,
        radius: 250,
        angle: 204,
        delay: 0.6,
        shape: "rounded-xl",
        rot: 45,
        entrance: "spiral",
    },
    {
        Icon: IconTrophy,
        color: "text-amber-500 dark:text-amber-400",
        size: 48,
        radius: 190,
        angle: 255,
        delay: 0.4,
        shape: "rounded-[1.5rem]",
        rot: -5,
        entrance: "spring",
    },
    {
        Icon: IconTarget,
        color: "text-orange-500 dark:text-orange-400",
        size: 35,
        radius: 230,
        angle: 306,
        delay: 0.7,
        shape: "rounded-full",
        rot: 15,
        entrance: "drift",
    },
];

const particleIcons = [
    {
        Icon: IconStar,
        color: "text-yellow-400",
        size: 18,
        radius: 130,
        angle: 25,
        delay: 0.15,
        shape: "rounded-full",
        rot: 0,
        entrance: "spiral",
    },
    {
        Icon: IconSparkles,
        color: "text-blue-400",
        size: 22,
        radius: 260,
        angle: 76,
        delay: 0.45,
        shape: "rounded-lg",
        rot: 15,
        entrance: "fadeDrop",
    },
    {
        Icon: IconAtom,
        color: "text-indigo-400",
        size: 24,
        radius: 190,
        angle: 127,
        delay: 0.35,
        shape: "rounded-full",
        rot: -20,
        entrance: "drift",
    },
    {
        Icon: IconPlanet,
        color: "text-purple-400",
        size: 20,
        radius: 250,
        angle: 178,
        delay: 0.55,
        shape: "rounded-xl",
        rot: 30,
        entrance: "spring",
    },
    {
        Icon: IconCircle,
        color: "text-rose-300",
        size: 12,
        radius: 150,
        angle: 229,
        delay: 0.25,
        shape: "rounded-full",
        rot: 0,
        entrance: "fadeDrop",
    },
    {
        Icon: IconStar,
        color: "text-yellow-400",
        size: 14,
        radius: 220,
        angle: 280,
        delay: 0.65,
        shape: "rounded-md",
        rot: 45,
        entrance: "spiral",
    },
    {
        Icon: IconPlus,
        color: "text-sky-400",
        size: 16,
        radius: 140,
        angle: 331,
        delay: 0.12,
        shape: "rounded-full",
        rot: -10,
        entrance: "drift",
    },
    {
        Icon: IconSparkles,
        color: "text-fuchsia-400",
        size: 18,
        radius: 270,
        angle: 315,
        delay: 0.8,
        shape: "rounded-lg",
        rot: -25,
        entrance: "spring",
    },
    {
        Icon: IconPlus,
        color: "text-amber-400",
        size: 14,
        radius: 130,
        angle: 190,
        delay: 0.4,
        shape: "rounded-md",
        rot: 10,
        entrance: "fadeDrop",
    },
];

const allIcons = [
    ...mainIcons.map((i) => ({ ...i, type: "main" })),
    ...particleIcons.map((i) => ({ ...i, type: "particle" })),
];

export default function DecorativeFigurine() {
    return (
        <div className="hidden md:flex w-1/2 relative items-center justify-center pointer-events-auto select-none overflow-hidden border-l border-slate-200/50 dark:border-slate-800/50">
            <div className="relative w-[600px] h-[600px] flex items-center justify-center scale-75 xl:scale-100">
                {/* Whirlpool Background Effects */}
                <div className="absolute inset-0 flex items-center justify-center -z-20">
                    <div className="absolute w-[500px] h-[500px] bg-blue-400/20 dark:bg-blue-600/10 blur-[120px] rounded-full"></div>
                    <div className="absolute w-[350px] h-[350px] bg-indigo-300/20 dark:bg-indigo-500/10 blur-[100px] rounded-full translate-x-24 -translate-y-24"></div>

                    <motion.div
                        animate={{ rotate: 360 }}
                        transition={{
                            duration: 30,
                            repeat: Infinity,
                            ease: "linear",
                        }}
                        className="absolute w-[450px] h-[450px] border border-blue-500/20 dark:border-blue-400/10 rounded-full"
                        style={{
                            borderTopColor: "transparent",
                            borderLeftColor: "transparent",
                        }}
                    />
                    <motion.div
                        animate={{ rotate: -360 }}
                        transition={{
                            duration: 40,
                            repeat: Infinity,
                            ease: "linear",
                        }}
                        className="absolute w-[550px] h-[550px] border border-indigo-500/20 dark:border-indigo-400/10 rounded-full"
                        style={{
                            borderBottomColor: "transparent",
                            borderRightColor: "transparent",
                        }}
                    />
                    <motion.div
                        animate={{ rotate: 360 }}
                        transition={{
                            duration: 50,
                            repeat: Infinity,
                            ease: "linear",
                        }}
                        className="absolute w-[650px] h-[650px] border border-sky-500/10 dark:border-sky-400/5 rounded-full"
                        style={{
                            borderTopColor: "transparent",
                            borderRightColor: "transparent",
                        }}
                    />
                </div>

                {/* Central App Logo */}
                <motion.div
                    animate={{ scale: [1, 1.03, 1], y: [0, -5, 0] }}
                    transition={{
                        duration: 8,
                        repeat: Infinity,
                        ease: "easeInOut",
                    }}
                    whileHover={{ scale: 1.1, rotate: 2 }}
                    className="absolute z-20 cursor-pointer transition-all duration-300"
                >
                    {/* The logo's second "flag" shape is near-white with only a faint
                        outline — invisible on a light background with no backdrop. This
                        gradient chip (same ocean tokens as every navbar's logo) guarantees
                        contrast in both light and dark mode instead of relying on whatever
                        happens to be behind it. A soft white/blur halo sits behind the
                        circle itself (theme-aware: brighter in light mode, faint in dark)
                        so the circular chip reads as a distinct focal point rather than
                        blending into the whirlpool rings behind it. */}
                    <div className="relative flex items-center justify-center">
                        <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-white/60 dark:bg-white/10 blur-2xl" />
                        <div
                            className="rounded-full drop-shadow-2xl flex items-center justify-center p-5"
                            style={{ background: "linear-gradient(135deg, var(--mantine-color-ocean-9), var(--mantine-color-ocean-6))" }}
                        >
                            <Image
                                src={Logo}
                                alt="Flextudy Logo"
                                width={110}
                                height={110}
                            />
                        </div>
                    </div>
                </motion.div>

                {/* Orbiting Icons */}
                {allIcons.map((item, i) => {
                    const cx = Number(
                        (
                            Math.cos((item.angle * Math.PI) / 180) * item.radius
                        ).toFixed(4),
                    );
                    const cy = Number(
                        (
                            Math.sin((item.angle * Math.PI) / 180) * item.radius
                        ).toFixed(4),
                    );
                    const isMain = item.type === "main";

                    // Entrance Animations
                    const base: any = {
                        opacity: 0,
                        scale: 0.2,
                        x: 0,
                        y: 0,
                        rotate: 0,
                    };
                    const target: any = {
                        opacity: 1,
                        scale: 1,
                        x: 0,
                        y: 0,
                        rotate: 0,
                    };
                    const trans: any = { delay: item.delay, duration: 1.5 };

                    if (item.entrance === "spring") {
                        base.x = -cx;
                        base.y = -cy;
                        trans.type = "spring";
                        trans.bounce = 0.5;
                    } else if (item.entrance === "drift") {
                        base.x = -cx * 0.5;
                        base.y = -cy * 0.5;
                        trans.ease = "easeOut";
                        trans.duration = 2;
                    } else if (item.entrance === "spiral") {
                        base.x = -cx;
                        base.y = -cy;
                        base.rotate = -180;
                        trans.ease = "backOut";
                        trans.duration = 1.8;
                    } else if (item.entrance === "fadeDrop") {
                        base.x = 0;
                        base.y = -40;
                        trans.ease = "easeOut";
                    }

                    return (
                        <div
                            key={i}
                            className="absolute z-10 pointer-events-none"
                            style={{
                                left: `calc(50% + ${cx}px)`,
                                top: `calc(50% + ${cy}px)`,
                                transform: "translate(-50%, -50%)",
                            }}
                        >
                            <motion.div
                                initial={base}
                                animate={target}
                                transition={trans}
                            >
                                <motion.div
                                    animate={{
                                        y: [0, isMain ? -10 : -6, 0],
                                        x: [0, isMain ? 6 : 4, 0],
                                        rotate: [
                                            item.rot,
                                            item.rot + 8,
                                            item.rot,
                                        ],
                                    }}
                                    transition={{
                                        duration: 5 + item.delay * 2,
                                        repeat: Infinity,
                                        ease: "easeInOut",
                                        delay: item.delay,
                                    }}
                                    whileHover={
                                        isMain
                                            ? { scale: 1.15 }
                                            : { scale: 1.25 }
                                    }
                                    className={`pointer-events-auto flex items-center justify-center ${item.color} ${item.shape} ${
                                        isMain
                                            ? "bg-white/80 dark:bg-slate-800/80 backdrop-blur-md p-3.5 shadow-lg border border-slate-100 dark:border-slate-700 cursor-pointer"
                                            : "bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm p-2 shadow-sm border border-slate-100/50 dark:border-slate-700/50 opacity-80"
                                    }`}
                                >
                                    <item.Icon
                                        strokeWidth={isMain ? 1.5 : 2}
                                        size={item.size}
                                        style={{
                                            transform: `rotate(${-item.rot}deg)`,
                                        }}
                                    />
                                </motion.div>
                            </motion.div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
