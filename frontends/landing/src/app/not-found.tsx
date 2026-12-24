import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { Mascot } from "@/components/mascot/Mascot";
import Link from "next/link";
import { fetchSiteContent } from "@/lib/siteContent";

export const metadata = { title: "Page not found - SRCC" };

export default async function NotFound() {
    return (
        <SiteContentProvider initialData={await fetchSiteContent()}>
            <LandingShell>
                <section className="flex min-h-[70vh] flex-col items-center justify-center gap-6 px-6 py-24 text-center">
                    <Mascot pose="lost" size={170} />
                    <div><h1 className="text-3xl font-black text-[#11224E] sm:text-4xl">This page does not exist</h1><p className="mx-auto mt-3 max-w-md text-slate-600">The link may be old, or the address has a typing mistake.</p></div>
                    <Link href="/" className="press inline-flex min-h-12 items-center rounded-lg bg-[#11224E] px-6 font-bold text-white">Go to the home page</Link>
                </section>
            </LandingShell>
        </SiteContentProvider>
    );
}
