"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Brush2, Plus, FileImage } from "@tailgrids/icons";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useNotifications } from "@/lib/toast";
import { colors } from "@/theme/tokens";
import { TemplateCard, type TemplateCardData } from "./components/TemplateCard";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function CertificateTemplatesPage() {
    const router = useRouter();
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const notifications = useNotifications();
    const token = session?.access_token || "";

    const { data, isLoading, mutate } = useSWR(
        token ? ["/admin/document-templates?type=CERTIFICATE", token] : null,
        swrFetcher,
    );
    const templates: TemplateCardData[] = data?.templates || [];

    const [deleting, setDeleting] = useState<TemplateCardData | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const doDelete = async () => {
        if (!deleting) return;
        setDeleteLoading(true);
        try {
            const res = await apiFetch(`/admin/document-templates/${deleting.id}`, token, { method: "DELETE" });
            if (!res.success) throw new Error(res.error || "Failed to delete template");
            notifications.show({ color: "teal", message: "Template deleted." });
            mutate();
            setDeleting(null);
        } catch (err: any) {
            notifications.show({ color: "red", message: err.message || "Failed to delete template." });
        } finally {
            setDeleteLoading(false);
        }
    };

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1280px] w-full mx-auto space-y-4">
                <div className="flex flex-col items-start justify-between gap-4 lg:flex-row">
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        Design a certificate background once, place bound text/QR fields on it, then pick it when issuing a certificate - fields like student name and issue date are filled in automatically.
                    </p>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button variant="outline" color="gray" onClick={() => router.push("/certificates")}>Back to certificates</Button>
                        <Button leftSection={<Plus size={16} />} onClick={() => router.push("/certificate-templates/new")}>New template</Button>
                    </div>
                </div>
                {isLoading ? (
                    <p className="text-sm" style={{ color: c.textMuted }}>Loading templates...</p>
                ) : templates.length === 0 ? (
                    <EmptyState
                        icon={<FileImage size={32} />}
                        title="No certificate templates yet"
                        description="Create a template with a background image and bound fields to render real, downloadable certificates."
                        action={<Button leftSection={<Plus size={16} />} onClick={() => router.push("/certificate-templates/new")}>New template</Button>}
                    />
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {templates.map((t) => (
                            <TemplateCard key={t.id} template={t} onDelete={setDeleting} />
                        ))}
                    </div>
                )}
            </div>

            <ConfirmModal
                opened={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={doDelete}
                title="Delete template"
                message={deleting ? `Delete "${deleting.name}"? Certificates already issued from it keep their rendered file.` : ""}
                confirmLabel="Delete template"
                loading={deleteLoading}
                danger
            />
        </div>
    );
}
