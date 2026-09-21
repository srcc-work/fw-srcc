"use client";

import ThemeToggle from "./ThemeToggle";
import Image from "next/image";
import { Poppins } from "next/font/google";

const poppins = Poppins({ weight: ["600", "700", "800"], subsets: ["latin"] });
const Logo = require("@public/logo.png");

export default function Navbar() {
    return (
        <header className="fixed top-0 left-0 w-full h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex justify-between items-center px-6 z-50 transition-colors duration-300">
            <div className={`flex items-center gap-2.5 text-xl tracking-tight ${poppins.className}`}>
                {/* Never wrap the logo in a colored box/tile - locked 2026-09-11,
                    render it bare against whatever's behind it. */}
                <Image src={Logo} alt="Logo" width={30} height={30} />
                <span className="font-extrabold text-[#11224E] dark:text-[#E0F2FE] text-[20px]">
                    SRCC
                    <span className="text-[12px] font-medium text-slate-500 ml-2">
                        Login
                    </span>
                </span>
            </div>

            <div className="flex items-center gap-4">
                <ThemeToggle />
            </div>
        </header>
    );
}
