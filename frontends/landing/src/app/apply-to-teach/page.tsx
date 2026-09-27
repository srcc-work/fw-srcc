import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { ApplyHero } from "@/components/landing/apply/ApplyHero";
import { ApplyForm } from "@/components/landing/apply/ApplyForm";

export async function generateMetadata() {
    const seo = await fetchSeo("apply-to-teach");
    return { title: seo.title, description: seo.description };
}

export default async function ApplyToTeachPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <ApplyHero />
                <ApplyForm />
            </LandingShell>
        </SiteContentProvider>
    );
}
