"use client";

import { useRouter, useParams } from "next/navigation";
import useSWR from "swr";
import { Brush2 } from "@tailgrids/icons";
import { useAdmin } from "@/modules/admin/AdminContext";
import { apiFetch } from "@/lib/portal";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { CanvasEditor } from "../components/CanvasEditor";

const swrFetcher = async ([url, token]: [string, string]) => apiFetch(url, token);

export default function EditCertificateTemplatePage() {
    const router = useRouter();
    const params = useParams<{ templateId: string }>();
    const { session } = useAdmin();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;
    const token = session?.access_token || "";

    const { data, isLoading } = useSWR(
        token ? ["/admin/document-templates?type=CERTIFICATE", token] : null,
        swrFetcher,
    );
    const template = (data?.templates || []).find((t: any) => t.id === params.templateId);

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                {isLoading && <p className="text-sm" style={{ color: c.textMuted }}>Loading template...</p>}
                {!isLoading && !template && <p className="text-sm" style={{ color: c.textMuted }}>Template not found.</p>}
                {token && template && (
                    <CanvasEditor
                        token={token}
                        templateId={template.id}
                        initialName={template.name}
                        initialBackgroundImageUrl={template.backgroundImageUrl}
                        initialBackgroundImagePath={template.backgroundImagePath}
                        initialCanvasJson={template.canvasJson}
                        onCancel={() => router.push("/certificate-templates")}
                        onSaved={() => router.push("/certificate-templates")}
                    />
                )}
            </div>
        </div>
    );
}
