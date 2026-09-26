"use client";

import { PhoneOff } from "@/components/icons/ClassroomIcons";

interface LeaveButtonProps {
    onLeave: () => void;
    /** When set the button is disabled and this is shown as its tooltip. */
    disabledReason?: string | null;
    label?: string;
}

export default function LeaveButton({ onLeave, disabledReason = null, label = "Leave" }: LeaveButtonProps) {
    return (
        <button
            type="button"
            onClick={onLeave}
            disabled={!!disabledReason}
            title={disabledReason ?? label}
            className={`flex items-center gap-2 h-9 px-3 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#F87B1B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E1C42] ${
                disabledReason ? "bg-[#1D3163] text-[#5C6B85] cursor-not-allowed" : "bg-red-600 hover:bg-red-700 text-white"
            }`}
        >
            <PhoneOff size={16} />
            <span className="hidden sm:inline">{label}</span>
        </button>
    );
}
