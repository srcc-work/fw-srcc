import { Phone, Pin } from "@tailgrids/icons";

export default function AnnouncementBar() {
    return (
        <div className="bg-[#0A1836] text-white text-xs py-2 px-4 border-b border-white/10">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 overflow-hidden">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F87B1B] text-white uppercase tracking-wider shrink-0">
                        Admissions 2026&ndash;27
                    </span>
                    <span className="text-slate-300 hidden sm:inline">
                        Achiever &amp; Pace batch seats are open for enrollment &mdash; XI and XII, Commerce.
                    </span>
                </div>
                <div className="hidden lg:flex items-center gap-6 text-[11px] text-slate-300 font-medium shrink-0">
                    <span className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#F87B1B]" /> +91 00000 00000
                    </span>
                    <span className="text-white/20">|</span>
                    <span className="flex items-center gap-1.5">
                        <Pin className="w-3.5 h-3.5 text-[#F87B1B]" /> North Campus, Mumbai
                    </span>
                </div>
            </div>
        </div>
    );
}
