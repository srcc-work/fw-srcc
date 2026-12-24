"use client";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { OpenBook } from "@tailgrids/icons";
import { Select } from "@/components/ui/FormFields";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { TopicListEditor } from "./components/TopicListEditor";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

interface BatchOption {
    id: string;
    name: string;
    subject: string;
}

export default function CoursePlansPage() {
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";

    // Admin's batch list is paginated elsewhere (the Batches page); here we
    // just need every active batch/subject-slot for the picker, so pull a
    // large single page rather than reusing that page's infinite-scroll hook.
    const { data, isLoading } = useSWR(token ? [`/admin/batches?limit=100`, token] : null, swrFetcher);
    const batches: BatchOption[] = data?.batches || [];
    const options = useMemo(
        () => batches.map((b) => ({ label: `${b.name} (${b.subject})`, value: b.id })),
        [batches],
    );

    const [batchId, setBatchId] = useState<string | null>(null);
    const selected = batches.find((b) => b.id === batchId);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-5">
                <div>
                    <p className="text-sm mb-4" style={{ color: c.textMuted }}>
                        Define the topic/chapter list for a batch&apos;s subject-slot. Teachers mark topics covered
                        per class taught; students see a read-only progress view in My Subjects.
                    </p>
                    <Select
                        label="Batch (subject-slot)"
                        placeholder={isLoading ? "Loading batches..." : "Select a batch"}
                        data={options}
                        value={batchId}
                        onChange={setBatchId}
                    />
                </div>

                {selected && (
                    <TopicListEditor
                        key={selected.id}
                        batchId={selected.id}
                        batchLabel={`${selected.name} (${selected.subject})`}
                        token={token}
                    />
                )}
            </div>
        </div>
    );
}
