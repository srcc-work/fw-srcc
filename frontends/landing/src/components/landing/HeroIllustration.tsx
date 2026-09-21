import { HeroGraphic } from "./HeroGraphic";

/** Hero right-column scene - a flat education-themed SVG (open book +
 * graduation cap, see HeroGraphic.tsx) filling the frame, fading in on
 * mount with the surrounding floating accent dots. */
export function HeroIllustration() {
    return (
        <div className="rounded-2xl border-2 border-white shadow-2xl bg-[#11224E] aspect-[4/3] w-full overflow-hidden relative">
            <span
                className="absolute w-2 h-2 rounded-full bg-white/20 top-[14%] left-[12%] animate-srcc-float"
                style={{ animationDelay: "0.2s" }}
            />
            <span
                className="absolute w-1.5 h-1.5 rounded-full bg-[#F87B1B]/50 top-[76%] left-[16%] animate-srcc-float-slow"
                style={{ animationDelay: "0.7s" }}
            />
            <span
                className="absolute w-2 h-2 rounded-full bg-white/15 top-[18%] right-[12%] animate-srcc-float"
                style={{ animationDelay: "1s" }}
            />
            <span
                className="absolute w-1.5 h-1.5 rounded-full bg-[#F87B1B]/40 bottom-[20%] right-[14%] animate-srcc-float-slow"
                style={{ animationDelay: "0.4s" }}
            />

            <div
                className="absolute inset-0 flex items-center justify-center p-4 animate-srcc-fade-up"
                style={{ animationDelay: "0.15s" }}
            >
                <HeroGraphic />
            </div>
        </div>
    );
}
