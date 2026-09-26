"use client";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAdmin } from "@/modules/admin/AdminContext";
import { Tabs } from "@/components/ui/FormFields";
import { RunsTab } from "./components/RunsTab";
import { ProfilesTab } from "./components/ProfilesTab";
import { LegacyTab } from "./components/LegacyTab";

const TABS = [
    { value: "runs", label: "Payroll runs" },
    { value: "profiles", label: "Pay profiles" },
    { value: "legacy", label: "Legacy requests" },
];

export default function PayrollPage() {
    const { session } = useAdmin();
    const token = session?.access_token || "";
    const searchParams = useSearchParams();
    const highlightId = searchParams.get("highlight") || undefined;
    // Old TEACHER_PAYMENT_REQUESTED notifications deep-link to the legacy ledger.
    const [tab, setTab] = useState(highlightId ? "legacy" : "runs");

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto space-y-6">
                <Tabs value={tab} onChange={setTab} items={TABS} />
                {tab === "runs" && <RunsTab token={token} />}
                {tab === "profiles" && <ProfilesTab token={token} />}
                {tab === "legacy" && <LegacyTab token={token} highlightId={highlightId} />}
            </div>
        </div>
    );
}
