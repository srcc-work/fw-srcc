"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";

interface PeopleTab {
    href: string;
    label: string;
    count?: number;
}

/**
 * Heading-style switcher shared by /students and /teachers - real routes
 * (nav keeps them separate, see navConfig.ts), not a merged page. Gives
 * the directory pages a common "People" identity, matching the Stitch
 * mock's tabbed-directory structure without fabricating a Staff/Roles
 * tab that has no backend behind it yet.
 */
export function PeopleTabs({ tabs }: { tabs: PeopleTab[] }) {
    const pathname = usePathname();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    return (
        <nav className="flex items-baseline gap-5 mb-5" aria-label="People directories">
            {tabs.map((tab) => {
                const active = pathname === tab.href;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        aria-current={active ? "page" : undefined}
                        className="flex items-baseline gap-2 transition-colors"
                        style={{ color: active ? c.textPrimary : c.textMuted }}
                    >
                        <span className={active ? "text-2xl font-semibold" : "text-lg font-medium hover:opacity-80"}>{tab.label}</span>
                        {typeof tab.count === "number" && (
                            <span className="text-sm font-semibold tabular-nums" style={{ color: active ? colors.secondary : c.textMuted }}>
                                {tab.count}
                            </span>
                        )}
                    </Link>
                );
            })}
        </nav>
    );
}
