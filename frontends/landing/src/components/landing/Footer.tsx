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
        <footer className="bg-[#0A1836]">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 md:py-16 grid md:grid-cols-[1.1fr_2fr] gap-12">
                <div>
                    <Link href="/" className="flex items-center gap-2.5">
                        <Image src={Logo} alt="SRCC" width={36} height={36} />
                        <span className="font-extrabold text-white text-xl">SRCC</span>
                    </Link>
                    <p className="mt-4 text-sm text-slate-400 max-w-xs leading-relaxed">
                        A live-teaching platform built for Commerce coaching institutes - classes, recordings,
                        attendance, tests and fees, all in one place.
                    </p>
                    <div className="mt-5 text-sm text-slate-400 space-y-2.5">
                        <p className="flex items-center gap-2">
                            <Phone className="w-4 h-4 text-[#F87B1B]" /> +91 00000 00000
                        </p>
                        <p className="flex items-center gap-2">
                            <Envelope1 className="w-4 h-4 text-[#F87B1B]" /> hello@srcc.example
                        </p>
                        <p className="flex items-center gap-2">
                            <Pin className="w-4 h-4 text-[#F87B1B]" /> Mumbai, India
                        </p>
                    </div>
                    <div className="mt-6 flex items-center gap-3">
                        {socials.map((s) => (
                            <a
                                key={s.id}
                                href={s.href}
                                aria-label={s.label}
                                className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-slate-300 hover:bg-[#F87B1B] hover:text-white transition-colors"
                            >
                                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                                    <path d={SOCIAL_PATHS[s.platform] ?? SOCIAL_PATHS.instagram} />
                                </svg>
                            </a>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-8">
                    {FOOTER_COLUMNS.map((col) => (
                        <div key={col.title}>
                            <p className="font-bold text-sm text-white mb-4">{col.title}</p>
                            <ul className="space-y-2.5">
                                {col.links.map((link) => (
                                    <li key={link.label}>
                                        <a href={link.href} className="text-sm text-slate-400 hover:text-white transition-colors">
                                            {link.label}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </div>

            <div className="border-t border-white/10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">&copy; {new Date().getFullYear()} SRCC. All rights reserved.</p>
                    <p className="text-xs text-slate-500 flex items-center gap-2">
                        <Link href="/privacy" className="hover:text-white transition-colors">Privacy policy</Link>
                        <span>&middot;</span>
                        <Link href="/terms" className="hover:text-white transition-colors">Terms of service</Link>
                    </p>
                </div>
            </div>
        </footer>
    );
}
