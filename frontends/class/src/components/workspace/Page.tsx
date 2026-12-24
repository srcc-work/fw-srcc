import type { ReactNode } from "react";

/** Width and spacing every workspace screen shares. */
export const Page = ({ children }: { children: ReactNode }) => <div className="mx-auto w-full max-w-[1280px] space-y-6 p-4 sm:p-6">{children}</div>;

/** Filter with a count beside each choice. Scrolls sideways inside itself on phones. */
export function Tabs({ label, items, value, onChange }: { label: string; items: { value: string; label: string; count?: number }[]; value: string; onChange: (value: string) => void }) {
    return (
        <div role="group" aria-label={label} className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1 py-1">
            {items.map((i) => (
                <button key={i.value} type="button" aria-pressed={i.value === value} onClick={() => onChange(i.value)}
                    className={`flex min-h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition-colors ${i.value === value ? "border-[#11224E] bg-[#11224E] text-white dark:border-[#F87B1B] dark:bg-[#F87B1B]" : "border-slate-200 bg-white text-slate-600 hover:border-[#11224E] hover:text-[#11224E] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white"}`}>
                    {i.label}{i.count !== undefined && <span className="tabular-nums opacity-75">{i.count}</span>}
                </button>
            ))}
        </div>
    );
}
