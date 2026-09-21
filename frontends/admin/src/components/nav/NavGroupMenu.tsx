"use client";

import React from "react";
import type { NavGroup, NavItem } from "./navConfig";

function ItemRow({ item, active, badge, onNavigate }: { item: NavItem; active: boolean; badge: number; onNavigate: (href: string) => void }) {
    const Icon = item.icon;
    return (
        <button
            onClick={() => onNavigate(item.href)}
            className={`w-full flex items-start gap-3 px-3 py-2.5 rounded-lg text-left transition-colors ${
                active ? "bg-[#11224E]/5" : "hover:bg-slate-50"
            }`}
        >
            <span className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center ${active ? "bg-[#F87B1B]" : "bg-[#11224E]"} text-white`}>
                <Icon size={16} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                    <span className={`text-sm font-semibold truncate ${active ? "text-[#11224E]" : "text-slate-800"}`}>{item.label}</span>
                    {badge > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-rose-600 text-white font-bold shrink-0">
                            {badge > 99 ? "99+" : badge}
                        </span>
                    )}
                </span>
                {item.description && <span className="block text-xs text-slate-500 mt-0.5 truncate">{item.description}</span>}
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
    const isItemActive = (href: string) => activePath === href || activePath.startsWith(href + "/");

    return (
        <div className="relative" onMouseEnter={onOpen} onMouseLeave={onClose}>
            <button
                onClick={() => {
                    const first = group.items ? group.items[0].href : group.subgroups![0].items[0].href;
                    onNavigate(first);
                }}
                onFocus={onOpen}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                    active ? "bg-white/10 text-white font-semibold" : "text-white/60 hover:text-white font-medium"
                }`}
            >
                {active && <span className="w-1.5 h-1.5 rounded-full bg-[#F87B1B]" />}
                {group.label}
            </button>

            {isOpen && (
                <div
                    className={`absolute left-0 top-full pt-2 z-50`}
                    onMouseEnter={onOpen}
                    onMouseLeave={onClose}
                >
                    <div
                        className={`rounded-xl border border-slate-200 bg-white shadow-lg p-2 text-slate-800 ${
                            group.subgroups ? "flex gap-2 w-[560px]" : "w-[300px]"
                        }`}
                    >
                        {group.items &&
                            group.items.map((item) => (
                                <ItemRow key={item.href} item={item} active={isItemActive(item.href)} badge={badgeFor(item.badgeKey)} onNavigate={onNavigate} />
                            ))}
                        {group.subgroups &&
                            group.subgroups.map((sub) => (
                                <div key={sub.label} className="flex-1 min-w-0">
                                    <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">{sub.label}</p>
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
