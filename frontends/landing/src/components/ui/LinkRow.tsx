import { ArrowRight } from "@tailgrids/icons";

/** Bottom footer link row for scannable cards (features/personas) - one
 * shared treatment so every card's "explore this" affordance looks and
 * behaves the same. */
export function LinkRow({ label, tone = "navy" }: { label: string; tone?: "navy" | "orange" }) {
    const toneClass = tone === "orange" ? "text-[#F87B1B]" : "text-[#11224E]";
    return (
        <div className={`pt-5 border-t border-slate-200 flex items-center justify-between text-xs font-bold ${toneClass}`}>
            <span>{label}</span>
            <ArrowRight className="w-4 h-4" />
        </div>
    );
}
