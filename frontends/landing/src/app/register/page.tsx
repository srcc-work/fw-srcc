import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { RegisterHero } from "@/components/landing/register/RegisterHero";
import { RegisterWizard } from "@/components/landing/register/RegisterWizard";

export const metadata = {
    title: "Register - SRCC",
    description: "Register for SRCC - book career counselling, pay the registration fee, and pick your batch.",
};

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
