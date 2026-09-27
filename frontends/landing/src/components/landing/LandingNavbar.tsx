"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { MenuHamburger1, Xmark, ArrowRight } from "@tailgrids/icons";
import Logo from "@public/logo.png";
import { Button } from "@/components/ui/Button";
import { useLandingConfig } from "@/hooks/useSiteContent";
import { DEFAULT_NAV } from "@/lib/pageConfig";

/** Single-row masthead: wordmark left, plain text links with a current-page
 * underline, portal login + register on the right. Mobile opens a full
 * numbered menu sheet instead of a dropdown. */
export default function LandingNavbar() {
    const [open, setOpen] = useState(false);
    const pathname = usePathname();
    const nav = useLandingConfig("global", "nav", DEFAULT_NAV);
    const NAV_LINKS = nav.links.filter((l) => l.visible !== false);
    const authUrl = process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:3106";

    useEffect(() => {
        document.body.style.overflow = open ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [open]);

    return (
        <header className="sticky top-0 z-40 bg-white border-b border-slate-300">
            <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-6">
                <Link href="/" className="flex items-center gap-3 shrink-0" onClick={() => setOpen(false)}>
                    <Image src={Logo} alt={nav.brandName} width={30} height={36} className="shrink-0" />
                    <span className="hidden sm:flex flex-col leading-none">
                        <span className="text-lg font-black tracking-tight text-[#11224E]">{nav.brandName}</span>
                        <span className="mt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{nav.tagline}</span>
                    </span>
                </Link>

                <nav aria-label="Primary" className="hidden lg:flex items-stretch self-stretch gap-8">
                    {NAV_LINKS.map((l) => {
                        const active = pathname === l.href;
                        return (
                            <Link
                                key={`${l.href}-${l.label}`}
                                href={l.href}
                                aria-current={active ? "page" : undefined}
                                className={`relative flex items-center text-sm font-bold transition-colors ${
                                    active ? "text-[#11224E]" : "text-slate-500 hover:text-[#11224E]"
                                }`}
                            >
                                {l.label}
                                {active && <span className="absolute inset-x-0 -bottom-px h-0.5 bg-[#F87B1B]" />}
                            </Link>
                        );
                    })}
                </nav>

                <div className="hidden lg:flex items-center gap-5">
                    <a href={authUrl} className="text-sm font-bold text-slate-600 hover:text-[#11224E] transition-colors">
                        {nav.loginLabel}
                    </a>
                    <Button href={nav.registerHref} size="sm" variant="secondary" icon={<ArrowRight />}>
                        {nav.registerLabel}
                    </Button>
                </div>

                <button
                    type="button"
                    className="lg:hidden -mr-2 p-2 text-[#11224E]"
                    aria-label={open ? "Close menu" : "Open menu"}
                    aria-expanded={open}
                    onClick={() => setOpen((o) => !o)}
                >
                    {open ? <Xmark className="w-6 h-6" /> : <MenuHamburger1 className="w-6 h-6" />}
                </button>
            </div>

            {open && (
                <div className="lg:hidden fixed inset-x-0 top-16 bottom-0 z-40 bg-white overflow-y-auto">
                    <nav aria-label="Mobile" className="px-4 sm:px-6 py-6">
                        <ol className="border-t border-slate-300">
                            {NAV_LINKS.map((l, i) => (
                                <li key={`${l.href}-${l.label}`} className="border-b border-slate-300">
                                    <Link
                                        href={l.href}
                                        onClick={() => setOpen(false)}
                                        className="flex items-baseline gap-5 py-5 text-2xl font-black tracking-tight text-[#11224E]"
                                    >
                                        <span className="w-8 text-sm font-bold tabular-nums text-[#F87B1B]">{String(i + 1).padStart(2, "0")}</span>
                                        {l.label}
                                    </Link>
                                </li>
                            ))}
                        </ol>
                        <div className="mt-8 flex flex-col gap-3">
                            <Button href={nav.registerHref} size="lg" variant="secondary" icon={<ArrowRight />} onClick={() => setOpen(false)}>
                                {nav.registerLabel}
                            </Button>
                            <Button href={authUrl} size="lg" variant="outline" onClick={() => setOpen(false)}>
                                {nav.loginLabel}
                            </Button>
                        </div>
                    </nav>
                </div>
            )}
        </header>
    );
}
