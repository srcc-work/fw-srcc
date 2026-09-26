"use client";

import { Suspense } from "react";
import { Reload } from "@tailgrids/icons";
import AuthForm from "../components/AuthForm";
import LoginMascot from "../components/LoginMascot";
import Navbar from "@/components/Navbar";

/** Brand stage on the left (mascot + statement), sign-in sheet on the right -
 * a 7/5 split with a solid navy stage, not an even two-column form/illustration. */
export default function AuthPage() {
    return (
        <div className="flex h-screen w-full flex-col overflow-hidden bg-white transition-colors duration-500 dark:bg-slate-950">
            <Navbar />
            <div className="flex min-h-0 w-full flex-1 flex-col md:flex-row">
                <aside className="relative hidden min-h-0 flex-col items-center justify-center gap-8 overflow-hidden bg-[#11224E] p-10 md:flex md:w-7/12">
                    <LoginMascot />
                    <div className="max-w-md text-center">
                        <p className="text-2xl font-semibold leading-snug text-white">Rigorous preparation. Uncompromising standards.</p>
                        <span className="mx-auto mt-4 block h-0.5 w-10 bg-[#F87B1B]" />
                    </div>
                </aside>

                <main className="flex min-h-0 w-full flex-col items-center justify-center bg-white p-6 dark:bg-slate-950 sm:p-10 md:w-5/12">
                    <div className="w-full max-w-md">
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
