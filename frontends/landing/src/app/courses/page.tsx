import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { ConfigMasthead } from "@/components/landing/ConfigMasthead";
import { fetchSiteContent, fetchSeo, fetchCatalogue } from "@/lib/siteContent";
import { DEFAULT_COURSES_HERO } from "@/lib/pageConfig";
import { CoursesCatalogue } from "@/components/landing/courses/CoursesCatalogue";

export async function generateMetadata() {
    const seo = await fetchSeo("courses");
    return { title: seo.title, description: seo.description };
}

export default async function Page() {
    const [content, items] = await Promise.all([fetchSiteContent(), fetchCatalogue()]);
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <ConfigMasthead page="courses" fallback={DEFAULT_COURSES_HERO} />
                <CoursesCatalogue initial={items} />
            </LandingShell>
        </SiteContentProvider>
    );
}
