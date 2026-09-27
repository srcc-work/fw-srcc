"use client";

const PREFS = [
    { title: "Class reminders", hint: "An email 30 minutes before a class starts." },
    { title: "New student enrollments", hint: "When a new student joins your class." },
];

export function PreferencesTab() {
    return (
        <section id="settings-preferences" className="grid scroll-mt-24 gap-x-10 gap-y-4 py-8 md:grid-cols-[12rem_1fr]">
            <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Email notifications</h4>
                <p className="mt-1 text-xs text-slate-500">Choose what lands in your inbox.</p>
            </div>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {PREFS.map((p) => (
                    <li key={p.title}>
                        <label className="flex cursor-pointer items-start gap-3 px-4 py-3 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <input type="checkbox" className="mt-1" defaultChecked />
                            <span>
                                <span className="block text-sm font-medium text-slate-900 dark:text-white">{p.title}</span>
                                <span className="block text-xs text-slate-500">{p.hint}</span>
                            </span>
                        </label>
                    </li>
                ))}
            </ul>
        </section>
    );
}
