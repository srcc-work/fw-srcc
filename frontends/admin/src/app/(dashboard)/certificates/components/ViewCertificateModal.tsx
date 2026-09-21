"use client";
import { Download1, FileImage } from "@tailgrids/icons";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useColorScheme as useMantineColorScheme } from "@/theme/ColorSchemeProvider";
import { colors } from "@/theme/tokens";

export function ViewCertificateModal({
    title,
    fileUrl,
    onClose,
}: {
    title: string;
    fileUrl: string | null;
    onClose: () => void;
}) {
    const { colorScheme } = useMantineColorScheme();
    const c = colorScheme === "dark" ? colors.dark : colors;

    return (
        <Modal opened onClose={onClose} title={title} size="lg">
            {fileUrl ? (
                <div className="flex flex-col gap-4">
                    <img
                        src={fileUrl}
                        alt={title}
                        className="w-full rounded-lg border"
                        style={{ borderColor: c.border }}
                    />
                    <Button
                        variant="outline"
                        color="gray"
                        leftSection={<Download1 size={16} />}
                        className="self-end"
                        onClick={() => window.open(fileUrl, "_blank", "noreferrer")}
                    >
                        Download
                    </Button>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center gap-2 py-14 text-center">
                    <FileImage size={32} style={{ color: c.textMuted }} />
                    <p className="text-sm" style={{ color: c.textMuted }}>
                        No file was generated for this certificate - it was issued without a template.
                    </p>
                </div>
            )}
        </Modal>
    );
}
