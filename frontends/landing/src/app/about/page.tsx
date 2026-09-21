import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { AboutHero } from "@/components/landing/about/AboutHero";
import { AboutStatsBanner } from "@/components/landing/about/AboutStatsBanner";
import { AboutMissionVision } from "@/components/landing/about/AboutMissionVision";
import { AboutTimeline } from "@/components/landing/about/AboutTimeline";
import { AboutValues } from "@/components/landing/about/AboutValues";
import { AboutFacilities } from "@/components/landing/about/AboutFacilities";
import { AboutFacultyBoard } from "@/components/landing/about/AboutFacultyBoard";
import CTASection from "@/components/landing/CTASection";

export const metadata = {
    title: "About us - SRCC",
    description: "How SRCC's Commerce coaching institute became a single live-teaching platform for Achiever and Pace batches.",
};

export default async function AboutPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <AboutHero />
                <AboutStatsBanner />
                <AboutMissionVision />
                <AboutTimeline />
                <AboutValues />
                <AboutFacilities />
                <AboutFacultyBoard />
                <CTASection />
            </LandingShell>
        </SiteContentProvider>
    );
}
