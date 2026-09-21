"use client";

import { User2, Exit } from "@tailgrids/icons";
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
        <header className="fixed top-0 left-0 w-full h-16 bg-[var(--surface-card)]/80 backdrop-blur-md border-b border-[var(--border)] flex justify-between items-center px-6 z-50 transition-colors duration-300">
            <div className={`flex items-center gap-2.5 text-xl tracking-tight ${poppins.className}`}>
                <Image src={Logo} alt="Logo" width={30} height={30} />
                <span className="font-extrabold text-[#11224E] dark:text-[#E0F2FE] text-[20px]">
                    SRCC
                    <span className="text-[12px] font-medium text-[var(--text-muted)] ml-2">
                        Admin
                    </span>
                </span>
            </div>

            <div className="flex items-center gap-4">
                {session && onLogout && (
                    <div className="flex items-center gap-3 bg-[var(--surface)] border border-[var(--border)] py-1.5 px-3 rounded-full">
                        <div className="w-6 h-6 rounded-full bg-[#11224E] flex items-center justify-center overflow-hidden">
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
                                <User2 size={14} className="text-white" />
                            )}
                        </div>
                        <span className="text-sm font-medium text-[var(--text-primary)] max-w-[120px] truncate hidden sm:inline-block">
                            {(session.user?.user_metadata as any)?.full_name ||
                                session.user?.email}
                        </span>
                        <button
                            onClick={onLogout}
                            className="text-[var(--text-muted)] hover:text-rose-500 transition-colors ml-1"
                            aria-label="Logout"
                            title="Logout"
                        >
                            <Exit size={16} />
                        </button>
                    </div>
                )}
                <ThemeToggle />
            </div>
        </header>
    );
}
