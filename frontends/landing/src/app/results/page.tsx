import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { ConfigMasthead } from "@/components/landing/ConfigMasthead";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { DEFAULT_RESULTS_HERO } from "@/lib/pageConfig";
import { ResultsGrid } from "@/components/landing/results/ResultsGrid";

export async function generateMetadata() {
    const seo = await fetchSeo("results");
    return { title: seo.title, description: seo.description };
}

export default async function Page() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <ConfigMasthead page="results" fallback={DEFAULT_RESULTS_HERO} />
                <ResultsGrid />
            </LandingShell>
        </SiteContentProvider>
    );
}
