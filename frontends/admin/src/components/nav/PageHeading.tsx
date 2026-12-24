"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { findNavItem, groupForPath } from "./navConfig";

/** Page title taken from the menu, so a page and its menu entry always carry the same name. */
export function PageHeading({ title, actions, children }: { title?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
    const pathname = usePathname();
    const item = findNavItem(pathname), group = groupForPath(pathname);
    const heading = title ?? item?.label;
    if (!heading) return null;
    const Icon = item?.icon;
    return (
        <div className="page-strip border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto flex w-full max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-6 sm:px-6">
                <div className="flex min-w-0 items-center gap-4">
                    {Icon && (
                        <span className="depth-tile hidden size-14 shrink-0 items-center justify-center rounded-2xl bg-[#11224E] text-white sm:flex dark:bg-[#F87B1B]">
                            <Icon size={25} />
                        </span>
                    )}
                    <div className="min-w-0">
                        {group.label !== heading && <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">{group.label}</p>}
                        <h1 className="text-[1.625rem] font-black leading-tight tracking-tight text-[#11224E] sm:text-3xl dark:text-white">{heading}</h1>
                        {item?.description && <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{item.description}</p>}
                    </div>
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
                {children}
            </div>
        </div>
    );
}
