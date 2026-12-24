"use client";
// Identical in teach, class and admin: change all three.
import Link from "next/link";
import { useEffect } from "react";
import { Mascot, type MascotPose } from "@/components/mascot/Mascot";
import { Button } from "@/components/ui/Button";
import { HOME } from "@/components/nav/navConfig";

function Screen({ pose, title, text, children }: { pose: MascotPose; title: string; text: string; children: React.ReactNode }) {
    return (
        <div className="flex min-h-[70vh] w-full flex-col items-center justify-center gap-5 p-6 text-center">
            <Mascot pose={pose} size={150} />
            <div><h1 className="text-2xl font-bold text-[#11224E] dark:text-white">{title}</h1><p className="mx-auto mt-2 max-w-md text-slate-600 dark:text-slate-300">{text}</p></div>
            <div className="flex flex-wrap justify-center gap-3">{children}</div>
        </div>
    );
}
const home = <Link href={HOME} className="press inline-flex min-h-10 items-center rounded-lg bg-[#11224E] px-4 text-sm font-semibold text-white dark:bg-[#F87B1B]">Go to the dashboard</Link>;

export const NotFoundScreen = () => <Screen pose="lost" title="This page does not exist" text="The link may be old, or the address has a typing mistake.">{home}</Screen>;

export function ErrorScreen({ error, reset }: { error: Error; reset: () => void }) {
    useEffect(() => { console.error(error); }, [error]);
    return <Screen pose="lost" title="This page stopped working" text="Nothing you saved is lost. Try again, and if it keeps happening tell the office what you were doing."><Button variant="outline" onClick={reset}>Try again</Button>{home}</Screen>;
}
