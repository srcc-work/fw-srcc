import LandingShell from "@/components/landing/LandingShell";
import AboutContent from "./AboutContent";
import { getSiteContent } from "@/lib/siteContent";

export default async function AboutPage() {
  const siteContent = await getSiteContent();

  return (
    <LandingShell siteContent={siteContent}>
      <AboutContent
        values={siteContent?.aboutValues ?? []}
        commitments={siteContent?.aboutCommitments ?? []}
        team={siteContent?.teamMembers ?? []}
        settings={siteContent?.settings ?? null}
      />
    </LandingShell>
  );
}
