"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PageTransition } from "@/modules/student/components";
import { PageShell } from "@/components/PageShell";
import { Tabs } from "@/components/ui/FormFields";
import { MyBatchesTab } from "./components/MyBatchesTab";
import { BatchChangeTab } from "./components/BatchChangeTab";

function BatchesPageInner() {
    const searchParams = useSearchParams();
    const initialTab = searchParams.get("tab") === "change-request" ? "change-request" : "my-batches";
    const [tab, setTab] = useState(initialTab);

    return (
        <PageTransition>
            <PageShell>
                <div className="mx-auto w-full max-w-[1280px] p-4 sm:p-6">
                    <Tabs
                        value={tab}
                        onChange={setTab}
                        items={[
                            { value: "my-batches", label: "My Batches" },
                            { value: "change-request", label: "Change Request" },
                        ]}
                        className="mb-6"
                    />
                    {tab === "my-batches" ? <MyBatchesTab /> : <BatchChangeTab />}
                </div>
            </PageShell>
        </PageTransition>
    );
}

export default function MyBatchesPage() {
    return (
        <Suspense fallback={null}>
            <BatchesPageInner />
        </Suspense>
    );
}
