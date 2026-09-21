import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { ApplyHero } from "@/components/landing/apply/ApplyHero";
import { ApplyForm } from "@/components/landing/apply/ApplyForm";

export const metadata = {
    title: "Apply to teach - SRCC",
    description: "Apply to join SRCC's Commerce faculty council - Achiever and Pace batch teaching opportunities.",
};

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
