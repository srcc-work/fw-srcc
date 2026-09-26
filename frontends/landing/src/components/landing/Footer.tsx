"use client";

import Image from "next/image";
import Link from "next/link";
import Logo from "@public/logo.png";
import { Phone, Envelope1, Pin } from "@tailgrids/icons";
import { useSocialLinks } from "@/hooks/useSiteContent";
import type { SocialLinkRow } from "@/lib/siteContent";

const FOOTER_COLUMNS = [
    {
        title: "Programs",
        links: [
            { label: "Achiever XI", href: "/#programs" },
            { label: "Achiever XII", href: "/#programs" },
            { label: "Pace XI", href: "/#programs" },
            { label: "Pace XII", href: "/#programs" },
        ],
    },
    {
        title: "Institute",
        links: [
            { label: "About us", href: "/about" },
            { label: "Our team", href: "/team" },
            { label: "Faculty council", href: "/team" },
            { label: "Contact", href: "/contact" },
        ],
    },
    {
        title: "Platform",
        links: [
            { label: "Live classes", href: "/#features" },
            { label: "Recordings", href: "/#features" },
            { label: "Test series", href: "/#features" },
            { label: "Certificates", href: "/#features" },
        ],
    },
    {
        title: "Support",
        links: [
            { label: "FAQs", href: "/#faq" },
            { label: "Fee collection", href: "/#programs" },
            { label: "Student portal", href: "/contact" },
            { label: "Apply to teach", href: "/apply-to-teach" },
        ],
    },
];

// Inline SVG path data per platform key - `socialLinks.platform` is a fixed
// icon key resolved through this allowlist, never executed as code.
const SOCIAL_PATHS: Record<string, string> = {
    instagram:
        "M12 2c-2.72 0-3.06.01-4.12.06-1.06.05-1.79.22-2.43.47-.66.26-1.22.6-1.77 1.16A4.9 4.9 0 0 0 2.53 5.5c-.25.64-.42 1.37-.47 2.43C2.01 8.99 2 9.33 2 12s.01 3.01.06 4.07c.05 1.06.22 1.79.47 2.43.26.66.6 1.22 1.16 1.77.55.56 1.11.9 1.77 1.16.64.25 1.37.42 2.43.47C8.94 21.99 9.28 22 12 22s3.06-.01 4.12-.06c1.06-.05 1.79-.22 2.43-.47a4.9 4.9 0 0 0 1.77-1.16 4.9 4.9 0 0 0 1.16-1.77c.25-.64.42-1.37.47-2.43.05-1.06.06-1.4.06-4.07s-.01-3.01-.06-4.07c-.05-1.06-.22-1.79-.47-2.43a4.9 4.9 0 0 0-1.16-1.77A4.9 4.9 0 0 0 18.55.53C17.91.28 17.18.11 16.12.06 15.06.01 14.72 0 12 0Zm0 5.4A6.6 6.6 0 1 1 5.4 12 6.6 6.6 0 0 1 12 5.4Zm0 10.9A4.3 4.3 0 1 0 7.7 12 4.3 4.3 0 0 0 12 16.3Zm6.9-11.15a1.54 1.54 0 1 1-1.54-1.54 1.54 1.54 0 0 1 1.54 1.54Z",
    youtube:
        "M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6a3 3 0 0 0-2.1 2.1A31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8ZM9.6 15.5v-7l6.3 3.5Z",
    x: "M18.24 2h3.3l-7.2 8.2L23 22h-6.62l-5.2-6.8L5.2 22H1.9l7.7-8.8L1 2h6.78l4.7 6.2Zm-1.16 18.1h1.83L6.98 3.8H5.02Z",
};

const DEFAULT_SOCIALS: SocialLinkRow[] = [
    { id: "default-instagram", platform: "instagram", label: "Instagram", href: "#", sortOrder: 0, isVisible: true },
    { id: "default-youtube", platform: "youtube", label: "YouTube", href: "#", sortOrder: 1, isVisible: true },
    { id: "default-x", platform: "x", label: "X (Twitter)", href: "#", sortOrder: 2, isVisible: true },
];

export default function Footer() {
    const socials = useSocialLinks(DEFAULT_SOCIALS);
    return (
        <footer className="bg-[#11224E] text-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 md:pt-20">
                <div className="grid gap-8 lg:grid-cols-12 lg:items-end pb-12 md:pb-16 border-b border-white/15">
                    <div className="lg:col-span-8">
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#F87B1B]">Admissions 2026&ndash;27</p>
                        <p className="mt-4 text-3xl sm:text-4xl md:text-5xl font-black leading-[1.06] tracking-tight max-w-3xl">
                            Small cohorts. Named faculty. Every class recorded.
                        </p>
                    </div>
                    <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
                        <a
                            href="/register"
                            className="inline-flex items-center justify-center rounded-md bg-[#F87B1B] px-6 py-3.5 text-sm font-bold text-[#11224E] hover:bg-[#ff8d36] transition-colors"
                        >
                            Register for a batch
                        </a>
                        <a
                            href="/contact"
                            className="inline-flex items-center justify-center rounded-md border border-white/30 px-6 py-3.5 text-sm font-bold text-white hover:bg-white/10 transition-colors"
                        >
                            Talk to admissions
                        </a>
                    </div>
                </div>

                <div className="grid gap-x-10 gap-y-10 py-12 md:py-14 sm:grid-cols-2 lg:grid-cols-5">
                    {FOOTER_COLUMNS.map((col, i) => (
                        <nav key={col.title} aria-label={col.title}>
                            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300 pb-3 mb-3 border-b border-white/15">
                                <span className="tabular-nums text-[#F87B1B] mr-2">{String(i + 1).padStart(2, "0")}</span>
                                {col.title}
                            </p>
                            <ul className="space-y-2.5">
                                {col.links.map((link) => (
                                    <li key={link.label}>
                                        <a href={link.href} className="text-sm text-slate-300 hover:text-white transition-colors">
                                            {link.label}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    ))}
                    <div>
                        <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-300 pb-3 mb-3 border-b border-white/15">
                            <span className="tabular-nums text-[#F87B1B] mr-2">05</span>Reach us
                        </p>
                        <ul className="space-y-2.5 text-sm text-slate-300">
                            <li className="flex items-center gap-2"><Phone className="w-4 h-4 text-[#F87B1B] shrink-0" /> +91 00000 00000</li>
                            <li className="flex items-center gap-2"><Envelope1 className="w-4 h-4 text-[#F87B1B] shrink-0" /> hello@srcc.example</li>
                            <li className="flex items-center gap-2"><Pin className="w-4 h-4 text-[#F87B1B] shrink-0" /> Mumbai, India</li>
                        </ul>
                    </div>
                </div>

                <div className="border-t border-white/15 py-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <Link href="/" className="flex items-center gap-3">
                        <Image src={Logo} alt="SRCC" width={22} height={26} />
                        <span className="text-xs text-slate-400">&copy; {new Date().getFullYear()} SRCC. All rights reserved.</span>
                    </Link>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs text-slate-400">
                        <Link href="/privacy" className="hover:text-white transition-colors">Privacy policy</Link>
                        <Link href="/terms" className="hover:text-white transition-colors">Terms of service</Link>
                        <span className="flex items-center gap-4">
                            {socials.map((s) => (
                                <a key={s.id} href={s.href} aria-label={s.label} className="text-slate-300 hover:text-[#F87B1B] transition-colors">
                                    <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden>
                                        <path d={SOCIAL_PATHS[s.platform] ?? SOCIAL_PATHS.instagram} />
                                    </svg>
                                </a>
                            ))}
                        </span>
                    </div>
                </div>
            </div>
        </footer>
    );
}
