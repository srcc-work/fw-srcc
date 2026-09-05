"use client";

import { Suspense } from "react";
import { IconLoader2 } from "@tabler/icons-react";
const Loader2 = (p: any) => <IconLoader2 {...p} />;
import AuthForm from "../components/AuthForm";
import DecorativeFigurine from "../components/DecorativeFigurine";
import Navbar from "@/components/Navbar";
import { GradientMesh } from "@/components/backgrounds/GradientMesh";

export default function AuthPage() {
    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white flex pt-16 transition-colors duration-500 relative overflow-hidden">
            <GradientMesh variant="hero" />
            {/* Stitch's line-art illustration, repurposed as a soft zoomed/
                blurred backdrop behind the animated figurine. */}
            <div
                aria-hidden
                className="absolute inset-0 -z-[1] opacity-[0.15] dark:opacity-[0.12] pointer-events-none"
                style={{
                    backgroundImage: "url(/illustrations/login-line-art.jpg)",
                    backgroundSize: "160%",
                    backgroundPosition: "75% 50%",
                    backgroundRepeat: "no-repeat",
                    filter: "blur(18px)",
                }}
            />
            <Navbar />

            <div className="w-full md:w-1/2 flex flex-col items-center justify-center p-4 pb-4 z-10 relative gap-4">
                <Suspense
                    fallback={
                        <div className="mt-32">
                            <Loader2
                                className="animate-spin text-blue-600"
                                size={32}
                            />
                        </div>
                    }
                >
                    <AuthForm />
                </Suspense>
                <p className="text-xs text-slate-400 dark:text-slate-500">
                    © {new Date().getFullYear()} Flextudy. All rights reserved.
                </p>
            </div>

            <DecorativeFigurine />
        </div>
    );
}
