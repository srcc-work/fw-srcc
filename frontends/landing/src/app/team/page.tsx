import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent, fetchSeo } from "@/lib/siteContent";
import { PageBlocks } from "@/components/landing/PageBlocks";
import { TeamHero } from "@/components/landing/team/TeamHero";
import { TeamLeadership } from "@/components/landing/team/TeamLeadership";
import { TeamFacultyGrid } from "@/components/landing/team/TeamFacultyGrid";
import { TeamPedagogyPillars } from "@/components/landing/team/TeamPedagogyPillars";
import { TeamRecruitmentCTA } from "@/components/landing/team/TeamRecruitmentCTA";
import { TeamCounsellingForm } from "@/components/landing/team/TeamCounsellingForm";

export async function generateMetadata() {
    const seo = await fetchSeo("team");
    return { title: seo.title, description: seo.description };
}

export default async function TeamPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <PageBlocks
                    page="team"
                    blocks={{
                        hero: <TeamHero />,
                        leadership: <TeamLeadership />,
                        "faculty-grid": <TeamFacultyGrid />,
                        "pedagogy-pillars": <TeamPedagogyPillars />,
                        counselling: <TeamCounsellingForm />,
                        "recruitment-cta": <TeamRecruitmentCTA />,
                    }}
                />
            </LandingShell>
        </SiteContentProvider>
    );
}
