"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { Poppins } from "next/font/google";
import { User2, Exit, ArrowLeft } from "@tailgrids/icons";
import { rewriteAssetUrl } from "@/lib/portal";

const poppins = Poppins({ weight: ["700", "800"], subsets: ["latin"], display: "swap" });
const Logo = require("@public/logo.png");

/**
 * Slim app bar for full-screen routes (live classroom, recording replay).
 * Mirrors the dashboard top nav (navy bar, orange underline, bare logo) so
 * moving between the dashboard and these pages does not change the chrome.
 */
export default function Navbar({
    session,
    onLogout,
}: {
    session?: any;
    onLogout?: () => void;
}) {
    const router = useRouter();
    const meta = session?.user?.user_metadata as any;
    const name: string = meta?.full_name || session?.user?.email || "";
    return (
        <header className="fixed top-0 left-0 w-full h-14 z-50 flex items-center justify-between gap-4 px-4 sm:px-6 bg-[#11224E] text-white border-b-2 border-[#F87B1B]">
            <div className="flex items-center gap-4 min-w-0">
                <button
                    type="button"
                    onClick={() => router.push("/")}
                    className="flex items-center gap-2 shrink-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                    aria-label="Go to dashboard"
                >
                    <Image src={Logo} alt="" width={27} height={32} priority className="shrink-0" />
                    <span className={`${poppins.className} text-lg font-extrabold leading-none`}>SRCC</span>
                </button>
                <button
                    type="button"
                    onClick={() => router.push("/")}
                    className="hidden sm:flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold text-white/80 hover:text-white hover:bg-white/10 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                >
                    <ArrowLeft size={16} />
                    Dashboard
                </button>
            </div>
            {session && onLogout && (
                <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-[#F87B1B] flex items-center justify-center overflow-hidden shrink-0">
                            {meta?.avatar_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={rewriteAssetUrl(meta.avatar_url)} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <User2 size={16} className="text-white" />
                            )}
                        </div>
                        <span className="hidden sm:block text-sm font-semibold max-w-[160px] truncate">{name}</span>
                    </div>
                    <button
                        type="button"
                        onClick={onLogout}
                        aria-label="Logout"
                        title="Logout"
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B]"
                    >
                        <Exit size={18} />
                    </button>
                </div>
            )}
        </header>
    );
}
