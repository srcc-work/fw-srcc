import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { PageBlocks } from "@/components/landing/PageBlocks";
import { AboutHero } from "@/components/landing/about/AboutHero";
import { AboutStatsBanner } from "@/components/landing/about/AboutStatsBanner";
import { AboutMissionVision } from "@/components/landing/about/AboutMissionVision";
import { AboutTimeline } from "@/components/landing/about/AboutTimeline";
import { AboutValues } from "@/components/landing/about/AboutValues";
import { AboutFacilities } from "@/components/landing/about/AboutFacilities";
import { AboutFacultyBoard } from "@/components/landing/about/AboutFacultyBoard";
import CTASection from "@/components/landing/CTASection";

export async function generateMetadata() {
    const seo = await fetchSeo("about");
    return { title: seo.title, description: seo.description };
}

export default async function AboutPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <PageBlocks
                    page="about"
                    blocks={{
                        hero: <AboutHero />,
                        "mission-vision": <AboutMissionVision />,
                        timeline: <AboutTimeline />,
                        stats: <AboutStatsBanner />,
                        values: <AboutValues />,
                        facilities: <AboutFacilities />,
                        "faculty-board": <AboutFacultyBoard />,
                        cta: <CTASection />,
                    }}
                />
            </LandingShell>
        </SiteContentProvider>
    );
}
