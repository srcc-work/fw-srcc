"use client";
import { AccountSecurity } from "@/components/AccountSecurity";

export function SecurityTab({ session }: { session: React.ComponentProps<typeof AccountSecurity>["session"] }) {
    return (
        <section id="settings-security" className="grid grid-cols-1 scroll-mt-24 gap-x-10 gap-y-4 border-b border-[var(--border)] py-8 md:grid-cols-[12rem_1fr]">
            <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Security</h4>
                <p className="mt-1 text-xs text-slate-500">Password and sign-in protection.</p>
            </div>
            <AccountSecurity session={session} />
        </section>
    );
}
