"use client";

import { useRouter } from "next/navigation";
import { Trash1, FileImage } from "@tailgrids/icons";
import { colors } from "@/theme/tokens";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";

export interface TemplateCardData {
    id: string;
    name: string;
    type: string;
    backgroundImageUrl: string | null;
    createdAt: string;
}

export function TemplateCard({ template, onDelete }: { template: TemplateCardData; onDelete: (template: TemplateCardData) => void }) {
    const router = useRouter();
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    return (
        <div
            className="rounded-2xl overflow-hidden flex flex-col cursor-pointer group"
            style={{ border: `1px solid ${c.border}`, backgroundColor: c.surfaceCard }}
            onClick={() => router.push(`/certificate-templates/${template.id}`)}
        >
            <div className="aspect-[4/3] flex items-center justify-center" style={{ backgroundColor: "#F1F5F9" }}>
                {template.backgroundImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={template.backgroundImageUrl} alt={template.name} className="w-full h-full object-cover" />
                ) : (
                    <FileImage size={28} style={{ color: c.textMuted }} />
                )}
            </div>
            <div className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: c.textPrimary }}>{template.name}</p>
                    <p className="text-xs" style={{ color: c.textMuted }}>{new Date(template.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
                </div>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onDelete(template);
                    }}
                    className="shrink-0 rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10"
                    style={{ color: colors.danger }}
                    aria-label="Delete template"
                >
                    <Trash1 size={16} />
                </button>
            </div>
        </div>
    );
}
