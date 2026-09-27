import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { RegisterHero } from "@/components/landing/register/RegisterHero";
import { RegisterWizard } from "@/components/landing/register/RegisterWizard";

export async function generateMetadata() {
    const seo = await fetchSeo("register");
    return { title: seo.title, description: seo.description };
}

export default async function RegisterPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <RegisterHero />
                <RegisterWizard />
            </LandingShell>
        </SiteContentProvider>
    );
}
