"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { MenuHamburger1, Xmark, ArrowRight } from "@tailgrids/icons";
import Logo from "@public/logo.png";
import { Button } from "@/components/ui/Button";
import {
    NavigationMenu,
    NavigationMenuList,
    NavigationMenuItem,
    NavigationMenuTrigger,
    NavigationMenuContent,
    NavigationMenuLink,
    NavigationMenuPositioner,
} from "@/components/tailgrids/core/navigation-menu";

const NAV_GROUPS = [
    {
        label: "Home",
        href: "/",
        sections: [
            { label: "Overview", href: "/#home" },
            { label: "Pedagogy", href: "/#features" },
            { label: "Batches", href: "/#programs" },
            { label: "Who it's for", href: "/#personas" },
            { label: "Testimonials", href: "/#testimonials" },
        ],
    },
    {
        label: "About",
        href: "/about",
        sections: [
            { label: "Overview", href: "/about#overview" },
            { label: "Mission & Vision", href: "/about#mission-vision" },
            { label: "Our Story", href: "/about#timeline" },
            { label: "Our Values", href: "/about#values" },
            { label: "Campus Facilities", href: "/about#facilities" },
            { label: "Faculty Board", href: "/about#faculty-board" },
        ],
    },
    {
        label: "Faculty",
        href: "/team",
        sections: [
            { label: "Overview", href: "/team#overview" },
            { label: "Leadership", href: "/team#leadership" },
            { label: "Faculty Council", href: "/team#faculty" },
            { label: "Why We Outperform", href: "/team#pedagogy" },
            { label: "Careers - Apply to Teach", href: "/apply-to-teach" },
            { label: "Counselling Desk", href: "/team#counselling" },
        ],
    },
    {
        label: "Contact",
        href: "/contact",
        sections: [
            { label: "Overview", href: "/contact#overview" },
            { label: "Enquiry Form", href: "/contact#form" },
            { label: "Campus Life", href: "/contact#campus-life" },
            { label: "FAQs", href: "/contact#faq" },
            { label: "Visit Us", href: "/contact#visit" },
        ],
    },
];

export default function LandingNavbar() {
    const [mobileOpen, setMobileOpen] = useState(false);
    const authUrl = process.env.NEXT_PUBLIC_AUTH_URL || "http://localhost:3106";

    return (
        <header className="sticky top-0 z-40 h-20 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-[0_1px_2px_rgba(17,34,78,0.04)] px-4 lg:px-8 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 text-xl tracking-tight font-bold">
                <Image src={Logo} alt="SRCC" width={40} height={40} className="shrink-0" />
                <div className="flex flex-col leading-tight">
                    <span className="font-extrabold text-[#11224E] text-[20px]">SRCC</span>
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-slate-400 -mt-0.5">Commerce Coaching</span>
                </div>
            </Link>

            <NavigationMenu className="hidden lg:flex max-w-none flex-none">
                <NavigationMenuList className="gap-1">
                    {NAV_GROUPS.map((group) => (
                        <NavigationMenuItem key={group.href}>
                            <NavigationMenuTrigger className="h-auto px-3.5 py-2 rounded-lg text-sm font-semibold text-slate-600 data-open:text-[#11224E] data-popup-open:text-[#11224E] hover:text-[#11224E] hover:bg-slate-100 data-open:bg-slate-100 data-popup-open:bg-slate-100 focus-visible:ring-[#F87B1B]/40">
                                {group.label}
                            </NavigationMenuTrigger>
                            <NavigationMenuContent className="group-data-[viewport=false]/navigation-menu:bg-white group-data-[viewport=false]/navigation-menu:border-slate-200 group-data-[viewport=false]/navigation-menu:shadow-lg min-w-56">
                                <div className="flex flex-col gap-0.5">
                                    {group.sections.map((section) => (
                                        <NavigationMenuLink
                                            key={section.href}
                                            href={section.href}
                                            closeOnClick
                                            className="h-auto justify-start px-3 py-2.5 rounded-lg text-sm font-medium text-slate-600 hover:text-[#11224E] hover:bg-slate-100 focus-visible:ring-[#F87B1B]/40"
                                        >
                                            {section.label}
                                        </NavigationMenuLink>
                                    ))}
                                    <Link
                                        href={group.href}
                                        className="mt-1 px-3 py-2.5 rounded-lg text-sm font-bold text-[#F87B1B] hover:bg-orange-50/60 transition-colors"
                                    >
                                        Visit {group.label} page &rarr;
                                    </Link>
                                </div>
                            </NavigationMenuContent>
                        </NavigationMenuItem>
                    ))}
                </NavigationMenuList>
                <NavigationMenuPositioner />
            </NavigationMenu>

            <div className="hidden lg:flex items-center gap-3">
                <a href={authUrl} className="px-4 py-2 text-sm font-bold text-slate-600 hover:text-[#11224E] transition-colors uppercase tracking-wide">
                    Portal login
                </a>
                <Button href="/register" size="sm" icon={<ArrowRight />}>
                    Book free counselling
                </Button>
            </div>

            <button
                type="button"
                className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                onClick={() => setMobileOpen((o) => !o)}
            >
                {mobileOpen ? <Xmark className="w-6 h-6" /> : <MenuHamburger1 className="w-6 h-6" />}
            </button>

            {mobileOpen && (
                <div className="lg:hidden absolute top-20 left-0 right-0 bg-white border-b border-slate-200 shadow-lg p-4 flex flex-col gap-1 max-h-[calc(100vh-5rem)] overflow-y-auto">
                    {NAV_GROUPS.map((group) => (
                        <div key={group.href} className="border-b border-slate-100 last:border-b-0 pb-2 mb-2 last:mb-0 last:pb-0">
                            <Link
                                href={group.href}
                                className="block px-4 py-2.5 rounded-lg text-sm font-bold text-[#11224E]"
                                onClick={() => setMobileOpen(false)}
                            >
                                {group.label}
                            </Link>
                            <div className="flex flex-col gap-0.5 pl-2">
                                {group.sections.map((section) => (
                                    <a
                                        key={section.href}
                                        href={section.href}
                                        className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100"
                                        onClick={() => setMobileOpen(false)}
                                    >
                                        {section.label}
                                    </a>
                                ))}
                            </div>
                        </div>
                    ))}
                    <div className="mt-2 pt-2 border-t border-slate-100 flex flex-col gap-2">
                        <a
                            href={authUrl}
                            className="px-4 py-2.5 rounded-lg text-sm font-semibold text-slate-600 border border-slate-200 text-center"
                            onClick={() => setMobileOpen(false)}
                        >
                            Portal login
                        </a>
                        <Button href="/register" className="justify-center" onClick={() => setMobileOpen(false)}>
                            Book free counselling
                        </Button>
                    </div>
                </div>
            )}
        </header>
    );
}
