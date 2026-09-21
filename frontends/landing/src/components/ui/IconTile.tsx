import type { ComponentType, SVGProps } from "react";

type Tone = "orange" | "navy" | "emerald" | "amber" | "rose" | "violet";

const TONE_CLASSES: Record<Tone, string> = {
    orange: "bg-[#F87B1B] text-white",
    navy: "bg-[#11224E] text-white",
    emerald: "bg-emerald-600 text-white",
    amber: "bg-amber-600 text-white",
    rose: "bg-rose-600 text-white",
    violet: "bg-violet-600 text-white",
};

/** Colored icon square used across feature/persona/value cards - one place
 * to keep the tone palette consistent instead of each card inventing its
 * own bg/text pairing. Solid bg + white icon, never a dull-tint bg with
 * matching-hue icon (duotone) - locked, see CLAUDE.md. */
export function IconTile({
    icon: Icon,
    tone = "orange",
    size = "md",
}: {
    icon: ComponentType<SVGProps<SVGSVGElement>>;
    tone?: Tone;
    size?: "md" | "lg";
}) {
    const dimension = size === "lg" ? "w-14 h-14" : "w-11 h-11";
    const iconSize = size === "lg" ? "w-7 h-7" : "w-6 h-6";
    return (
        <div className={`${dimension} rounded-xl flex items-center justify-center shrink-0 ${TONE_CLASSES[tone]}`}>
            <Icon className={iconSize} />
        </div>
    );
}
