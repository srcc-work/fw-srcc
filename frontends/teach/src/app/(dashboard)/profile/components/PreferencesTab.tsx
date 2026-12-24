"use client";
import { EmailChoices } from "@/components/EmailChoices";

export function PreferencesTab({ token }: { token?: string }) {
    return (
        <section id="settings-preferences" className="grid grid-cols-1 scroll-mt-24 gap-x-10 gap-y-4 py-8 md:grid-cols-[12rem_1fr]">
            <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Email notifications</h4>
                <p className="mt-1 text-xs text-slate-500">Choose what lands in your inbox.</p>
            </div>
            <EmailChoices token={token} />
        </section>
    );
}
