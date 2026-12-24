"use client";

import { Suspense } from "react";
import { Reload } from "@tailgrids/icons";
import AuthForm from "../components/AuthForm";
import { Scene3D } from "@/components/three/Scene3D";
import Navbar from "@/components/Navbar";

/** 3D campus on a navy stage on the left, the sign-in sheet on the right. */
export default function AuthPage() {
    return (
        <div className="flex h-screen w-full flex-col overflow-hidden bg-white transition-colors duration-500 dark:bg-slate-950">
            <Navbar />
            <div className="flex min-h-0 w-full flex-1 flex-col md:flex-row">
                <aside className="relative hidden min-h-0 overflow-hidden bg-[#11224E] md:block md:w-7/12">
                    <Scene3D kind="campus" className="!absolute inset-0" />
                    <p className="absolute inset-x-10 top-10 max-w-md text-3xl font-bold leading-tight text-white">Rigorous preparation. Uncompromising standards.</p>
                </aside>

                <main className="flex min-h-0 w-full flex-col items-center overflow-y-auto bg-white p-6 dark:bg-slate-950 sm:p-10 md:w-5/12">
                    <div className="my-auto w-full max-w-md">
                        <Suspense
                            fallback={
                                <div className="flex justify-center py-16">
                                    <Reload className="animate-spin text-[#11224E] dark:text-[#F87B1B]" size={32} />
                                </div>
                            }
                        >
                            <AuthForm />
                        </Suspense>
                    </div>
                </main>
            </div>
        </div>
    );
}
