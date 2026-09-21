"use client";

import { useRouter } from "next/navigation";
import { Brush2 } from "@tailgrids/icons";
import { useAdmin } from "@/modules/admin/AdminContext";
import { CanvasEditor } from "../components/CanvasEditor";

export default function NewCertificateTemplatePage() {
    const router = useRouter();
    const { session } = useAdmin();
    const token = session?.access_token || "";

    return (
        <div className="w-full">
            <div className="flex-1 p-6 max-w-[1200px] w-full mx-auto">
                {token && (
                    <CanvasEditor
                        token={token}
                        onCancel={() => router.push("/certificate-templates")}
                        onSaved={() => router.push("/certificate-templates")}
                    />
                )}
            </div>
        </div>
    );
}
