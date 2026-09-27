"use client";
import { Button } from "@/components/ui/Button";

export function SecurityTab() {
    return (
        <section id="settings-security" className="grid scroll-mt-24 gap-x-10 gap-y-4 border-b border-[var(--border)] py-8 md:grid-cols-[12rem_1fr]">
            <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Security</h4>
                <p className="mt-1 text-xs text-slate-500">Password and sign-in protection.</p>
            </div>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                <li className="flex items-center justify-between gap-4 px-4 py-3">
                    <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">Two-factor authentication</p>
                        <p className="text-xs text-slate-500">Add an extra layer of security.</p>
                    </div>
                    <Button variant="outline" size="sm">Enable</Button>
                </li>
                <li className="flex items-center justify-between gap-4 px-4 py-3">
                    <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">Password</p>
                        <p className="text-xs text-slate-500">Update your password.</p>
                    </div>
                    <Button variant="outline" size="sm">Update</Button>
                </li>
            </ul>
        </section>
    );
}
