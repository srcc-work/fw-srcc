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
 * Segmented tab strip shared by /students and /teachers - real routes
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
        <div
            className="inline-flex items-center gap-1 p-1 rounded-lg mb-5"
            style={{ backgroundColor: c.surface, border: `1px solid ${c.border}` }}
        >
            {tabs.map((tab) => {
                const active = pathname === tab.href;
                return (
                    <Link
                        key={tab.href}
                        href={tab.href}
                        className="px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5"
                        style={{
                            backgroundColor: active ? c.surfaceCard : "transparent",
                            color: active ? colors.primary : c.textMuted,
                            border: active ? `1px solid ${c.border}` : "1px solid transparent",
                        }}
                    >
                        <span>{tab.label}</span>
                        {typeof tab.count === "number" && (
                            <span
                                className="text-[10px] font-bold rounded-full px-1.5 py-0.5"
                                style={{
                                    backgroundColor: active ? colors.primary : c.border,
                                    color: active ? "#FFFFFF" : c.textMuted,
                                }}
                            >
                                {tab.count}
                            </span>
                        )}
                    </Link>
                );
            })}
        </div>
    );
}
