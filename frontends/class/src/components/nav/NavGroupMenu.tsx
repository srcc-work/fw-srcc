"use client";

import React from "react";
import type { NavGroup, NavItem } from "./navConfig";

function ItemRow({ item, active, badge, onNavigate }: { item: NavItem; active: boolean; badge: number; onNavigate: (href: string) => void }) {
    const Icon = item.icon;
    return (
        <button
            onClick={() => onNavigate(item.href)}
            className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                active ? "bg-[#11224E]/5 dark:bg-[#F87B1B]/10" : "hover:bg-neutral-50 dark:hover:bg-white/5"
            }`}
        >
            <span className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${active ? "bg-[#F87B1B]" : "bg-[#11224E]"} text-white`}>
                <Icon size={16} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                    <span className={`text-sm font-semibold truncate ${active ? "text-[#11224E] dark:text-[#F87B1B]" : "text-neutral-800 dark:text-slate-200"}`}>
                        {item.label}
                    </span>
                    {badge > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-600 text-white font-bold shrink-0">
                            {badge > 99 ? "99+" : badge}
                        </span>
                    )}
                </span>
                {item.description && <span className="block text-xs text-neutral-500 dark:text-slate-400 mt-0.5 truncate">{item.description}</span>}
            </span>
        </button>
    );
}

export function NavGroupMenu({
    group,
    active,
    activePath,
    badgeFor,
    onNavigate,
    isOpen,
    onOpen,
    onClose,
}: {
    group: NavGroup;
    active: boolean;
    activePath: string;
    badgeFor: (key?: "chat") => number;
    onNavigate: (href: string) => void;
    isOpen: boolean;
    onOpen: () => void;
    onClose: () => void;
}) {
    const isItemActive = (href: string) => activePath === href || (href !== "/" && activePath.startsWith(href + "/"));

    return (
        <div className="relative h-16 flex items-center" onMouseEnter={onOpen} onMouseLeave={onClose}>
            <button
                onClick={() => {
                    const first = group.items ? group.items[0].href : group.subgroups![0].items[0].href;
                    onNavigate(first);
                }}
                onFocus={onOpen}
                className={`relative flex items-center gap-1.5 px-3 h-16 text-sm font-medium transition-colors ${
                    active ? "text-white" : "text-white/60 hover:text-white"
                }`}
            >
                <group.icon size={16} />
                {group.label}
                {active && <span className="absolute bottom-0 left-3 right-3 h-0.5 bg-[#F87B1B] rounded-full" />}
            </button>

            {isOpen && (
                <div className="absolute left-0 top-full pt-0 z-50" onMouseEnter={onOpen} onMouseLeave={onClose}>
                    <div
                        className={`rounded-xl shadow-lg border p-2 bg-white dark:bg-[#112233] border-neutral-200 dark:border-[#1E3A4F] ${
                            group.subgroups ? "flex gap-2 w-[560px]" : "w-[280px]"
                        }`}
                    >
                        {group.items &&
                            group.items.map((item) => (
                                <ItemRow key={item.href} item={item} active={isItemActive(item.href)} badge={badgeFor(item.badgeKey)} onNavigate={onNavigate} />
                            ))}
                        {group.subgroups &&
                            group.subgroups.map((sub) => (
                                <div key={sub.label} className="flex-1 min-w-0">
                                    <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-slate-500">{sub.label}</p>
                                    <div className="flex flex-col gap-0.5">
                                        {sub.items.map((item) => (
                                            <ItemRow key={item.href} item={item} active={isItemActive(item.href)} badge={badgeFor(item.badgeKey)} onNavigate={onNavigate} />
                                        ))}
                                    </div>
                                </div>
                            ))}
                    </div>
                </div>
            )}
        </div>
    );
}
