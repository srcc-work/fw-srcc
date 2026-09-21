import type { ReactNode } from "react";
import { Card } from "./Card";

export function StatCard({
    value,
    label,
    icon,
    tone = "light",
}: {
    value: string;
    label: string;
    icon?: ReactNode;
    tone?: "light" | "dark";
}) {
    if (tone === "dark") {
        return (
            <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-6">
                {icon && <div className="w-9 h-9 rounded-lg bg-[#F87B1B] text-white flex items-center justify-center mb-4 [&>svg]:w-5 [&>svg]:h-5">{icon}</div>}
                <p className="text-3xl font-extrabold text-white">{value}</p>
                <p className="mt-1 text-sm text-slate-300">{label}</p>
            </div>
        );
    }
    return (
        <Card padding="md">
            {icon && <div className="w-9 h-9 rounded-lg bg-[#F87B1B] text-white flex items-center justify-center mb-4 [&>svg]:w-5 [&>svg]:h-5">{icon}</div>}
            <p className="text-3xl font-extrabold text-[#11224E]">{value}</p>
            <p className="mt-1 text-sm text-slate-500">{label}</p>
        </Card>
    );
}
