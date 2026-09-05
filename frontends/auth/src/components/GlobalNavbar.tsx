"use client";
import Image from "next/image";
import Logo from "@public/logo.png";
import { Poppins } from "next/font/google";

const poppins = Poppins({ weight: ["600", "700", "800"], subsets: ["latin"] });
import ThemeToggle from "./ThemeToggle";

export default function GlobalNavbar() {
    return (
        <header className="h-16 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] px-4 lg:px-6 flex items-center justify-between shrink-0 z-40 relative">
            <div className="flex items-center gap-4 lg:gap-6">
                <div
                    className={`flex items-center gap-2 text-xl tracking-tight ${poppins.className}`}
                >
                    <Image
                        src={Logo}
                        alt="Logo"
                        width={30}
                        height={30}
                        className="rounded-md shadow-sm"
                    />
                    <span className="font-extrabold text-[#0F172A] dark:text-[#E0F2FE] text-[20px]">
                        Flex<span className="text-[#0369A1]">tudy</span>
                        <span className="text-[12px] font-medium text-slate-500 ml-2">
                            Auth
                        </span>
                    </span>
                </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                <ThemeToggle />
            </div>
        </header>
    );
}
