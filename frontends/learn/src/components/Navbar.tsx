"use client";

import { IconUser, IconLogout } from "@tabler/icons-react";
const User = (p: any) => <IconUser {...p} />;
const LogOut = (p: any) => <IconLogout {...p} />;
import ThemeToggle from "./ThemeToggle";
import { rewriteAssetUrl } from "@/lib/portal";
import Image from "next/image";
import { Poppins } from "next/font/google";

const poppins = Poppins({ weight: ["600", "700", "800"], subsets: ["latin"] });
const Logo = require("@public/logo.png");

export default function Navbar({
    session,
    onLogout,
}: {
    session?: any;
    onLogout?: () => void;
}) {
    return (
        <header className="fixed top-0 left-0 w-full h-16 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex justify-between items-center px-6 z-50 transition-colors duration-300">
            <div
                className={`flex items-center gap-2 text-xl tracking-tight ${poppins.className}`}
            >
                <div
                    className="shrink-0 flex items-center justify-center rounded-lg bg-[#010824] dark:bg-transparent"
                    style={{ width: 32, height: 32 }}
                >
                    <Image src={Logo} alt="Logo" width={26} height={26} />
                </div>
                <span className="font-extrabold text-[#0F172A] dark:text-[#E0F2FE] text-[20px]">
                    Flex<span className="text-[#0369A1]">tudy</span>
                    <span className="text-[12px] font-medium text-slate-500 ml-2">
                        Learn
                    </span>
                </span>
            </div>

            <div className="flex items-center gap-4">
                {session && onLogout && (
                    <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 py-1.5 px-3 rounded-full">
                        <div className="w-6 h-6 rounded-full bg-sky-100 dark:bg-sky-900/50 flex items-center justify-center overflow-hidden">
                            {(session.user?.user_metadata as any)
                                ?.avatar_url ? (
                                <img
                                    src={rewriteAssetUrl(
                                        (session.user?.user_metadata as any)
                                            ?.avatar_url,
                                    )}
                                    alt="Profile"
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                <User
                                    size={14}
                                    className="text-sky-600 dark:text-sky-400"
                                />
                            )}
                        </div>
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300 max-w-[120px] truncate hidden sm:inline-block">
                            {(session.user?.user_metadata as any)?.full_name ||
                                session.user?.email}
                        </span>
                        <button
                            onClick={onLogout}
                            className="text-slate-400 hover:text-red-500 transition-colors ml-1"
                            aria-label="Logout"
                            title="Logout"
                        >
                            <LogOut size={16} />
                        </button>
                    </div>
                )}
                <ThemeToggle />
            </div>
        </header>
    );
}
