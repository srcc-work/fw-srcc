import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import { TeamHero } from "@/components/landing/team/TeamHero";
import { TeamLeadership } from "@/components/landing/team/TeamLeadership";
import { TeamFacultyGrid } from "@/components/landing/team/TeamFacultyGrid";
import { TeamPedagogyPillars } from "@/components/landing/team/TeamPedagogyPillars";
import { TeamRecruitmentCTA } from "@/components/landing/team/TeamRecruitmentCTA";
import { TeamCounsellingForm } from "@/components/landing/team/TeamCounsellingForm";

export const metadata = {
    title: "Our faculty - SRCC",
    description: "Meet SRCC's academic leadership and the subject-council faculty teaching every Achiever and Pace batch.",
};

export default async function TeamPage() {
    const content = await fetchSiteContent();
    return (
        <SiteContentProvider initialData={content}>
            <LandingShell>
                <TeamHero />
                <TeamLeadership />
                <TeamFacultyGrid />
                <TeamPedagogyPillars />
                <TeamCounsellingForm />
                <TeamRecruitmentCTA />
            </LandingShell>
        </SiteContentProvider>
    );
}
