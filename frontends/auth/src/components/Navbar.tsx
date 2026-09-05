"use client";

import ThemeToggle from "./ThemeToggle";
import { motion } from "motion/react";
import Image from "next/image";
import { Poppins } from "next/font/google";

const poppins = Poppins({ weight: ["600", "700", "800"], subsets: ["latin"] });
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
                className={`flex items-center gap-2 text-xl tracking-tight ${poppins.className}`}
            >
                <div
                    className="shrink-0 flex items-center justify-center rounded-lg bg-[#010824] dark:bg-transparent"
                    style={{ width: 28, height: 28 }}
                >
                    <Image src={Logo} alt="Logo" width={22} height={22} />
                </div>
                <span className="font-extrabold text-[#0F172A] dark:text-[#E0F2FE] text-[20px]">
                    Flex<span className="text-[#0369A1]">tudy</span>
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
