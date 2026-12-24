import Link from "next/link";
import { Mascot } from "@/components/mascot/Mascot";

export default function NotFound() {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-5 bg-white p-6 text-center dark:bg-slate-950">
            <Mascot pose="lost" size={150} />
            <h1 className="text-2xl font-bold text-[#11224E] dark:text-white">This page does not exist</h1>
            <Link href="/" className="press inline-flex min-h-11 items-center rounded-lg bg-[#11224E] px-5 text-sm font-semibold text-white dark:bg-[#F87B1B]">Go to sign in</Link>
        </main>
    );
}
