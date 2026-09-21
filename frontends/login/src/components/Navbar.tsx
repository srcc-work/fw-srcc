"use client";

import ThemeToggle from "./ThemeToggle";
import { motion } from "motion/react";
import Image from "next/image";
import { Roboto } from "next/font/google";

const roboto = Roboto({ weight: ["500", "700"], subsets: ["latin"] });
const Logo = require("@public/logo.png");

export default function Navbar() {
    return (
        <motion.header
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
            className="fixed top-0 left-0 w-full h-15 bg-white/60 dark:bg-slate-900/60 backdrop-blur-3xl border-b border-slate-200/50 dark:border-slate-800/50 flex justify-between items-center px-8 z-50 transition-colors duration-500 shadow-sm"
        >
            <div
                className={`flex items-center gap-2 text-xl tracking-tight ${roboto.className}`}
            >
                {/* Never wrap the logo in a colored box/tile - locked 2026-09-11,
                    render it bare against whatever's behind it. */}
                <Image src={Logo} alt="Logo" width={26} height={26} />
                <span className="font-extrabold text-[#0F172A] dark:text-[#E0F2FE] text-[20px]">
                    SRCC
                    <span className="text-[12px] font-medium text-slate-500 ml-2">
                        Auth
                    </span>
                </span>
            </div>

            <div className="flex items-center gap-4">
                <ThemeToggle />
            </div>
        </motion.header>
    );
}
