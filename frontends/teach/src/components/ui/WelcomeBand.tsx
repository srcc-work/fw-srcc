import type { ReactNode } from "react";
import { Scene3D } from "@/components/three/Scene3D";
import type { SceneKind } from "@/components/three/scene";

export function greeting(now = new Date()) {
    const hour = now.getHours();
    return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** Navy band at the top of each dashboard (identical in teach, class and admin): who, when,
 * the one thing that matters now, and a small decorative 3D scene on wide screens. */
export function WelcomeBand({ name, scene, actions, children }: { name: string; scene: SceneKind; actions?: ReactNode; children?: ReactNode }) {
    const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
    return (
        <section className="raise relative overflow-hidden rounded-3xl bg-[#11224E] text-white dark:bg-[#152a5e]">
            <Scene3D kind={scene} className="!absolute inset-y-0 right-0 hidden w-[36%] md:block" />
            <div className="relative flex min-h-[220px] flex-col justify-between gap-6 p-5 sm:p-8 md:max-w-[66%]">
                <div>
                    <p className="text-sm text-white/75">{today}</p>
                    <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">{greeting()}{name ? `, ${name}` : ""}</h1>
                </div>
                {children}
                {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
            </div>
        </section>
    );
}

export const BAND_BUTTON = "press press-orange inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#F87B1B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#E06A0F]";
export const BAND_BUTTON_LINE = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-white/35 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/10";
