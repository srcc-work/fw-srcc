import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, getApiBaseUrl } from "@/lib/siteContent";
import { VerifyResultCard, type VerifyResult } from "./components/VerifyResultCard";

export const metadata = {
    title: "Verify a certificate - SRCC",
    description: "Confirm the authenticity of a certificate issued by SRCC.",
};

async function fetchVerification(code: string): Promise<VerifyResult> {
    try {
        const res = await fetch(`${getApiBaseUrl()}/verify/${encodeURIComponent(code)}`, { cache: "no-store" });
        if (!res.ok) return { valid: false };
        const json = await res.json();
        if (!json?.success) return { valid: false };
        return json as VerifyResult;
    } catch {
        return { valid: false };
    }
}

export default async function VerifyCertificatePage({ params }: { params: Promise<{ code: string }> }) {
    const { code } = await params;
    const [result, content] = await Promise.all([fetchVerification(code), fetchSiteContent()]);

    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <div className="min-h-[70vh] flex items-center justify-center px-4 py-16 bg-slate-50">
                    <VerifyResultCard result={result} />
                </div>
            </LandingShell>
        </SiteContentProvider>
    );
}
