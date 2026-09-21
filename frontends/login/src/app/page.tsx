"use client";

import { Suspense } from "react";
import { Reload } from "@tailgrids/icons";
import AuthForm from "../components/AuthForm";
import LoginMascot from "../components/LoginMascot";
import Navbar from "@/components/Navbar";

export default function AuthPage() {
    return (
        <div className="h-screen w-full flex flex-col bg-white dark:bg-slate-950 transition-colors duration-500 overflow-hidden">
            <Navbar />
            <div className="flex-1 min-h-0 pt-15 w-full flex flex-col md:flex-row">
                {/* Left: Authentication core */}
                <div className="w-full md:w-1/2 h-full flex flex-col justify-center items-center p-6 sm:p-8 bg-white dark:bg-slate-950 border-r border-neutral-200 dark:border-slate-800 min-h-0">
                    <div className="w-full max-w-lg">
                        <Suspense
                            fallback={
                                <div className="py-16 flex justify-center">
                                    <Reload className="animate-spin text-[#11224E] dark:text-[#F87B1B]" size={32} />
                                </div>
                            }
                        >
                            <AuthForm />
                        </Suspense>
                    </div>
                </div>

                {/* Right: Mascot */}
                <div className="hidden md:flex md:w-1/2 h-full bg-neutral-50 dark:bg-slate-900 flex-col items-center justify-center p-6 relative overflow-hidden">
                    <LoginMascot />
                    <p className="mt-6 text-sm tracking-widest text-neutral-400 dark:text-slate-500 uppercase font-medium">
                        Rigorous preparation. Uncompromising standards.
                    </p>
                </div>
            </div>
        </div>
    );
}
