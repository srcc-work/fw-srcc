import LandingShell from "@/components/landing/LandingShell";
import { SiteContentProvider } from "@/components/landing/SiteContentProvider";
import { fetchSiteContent } from "@/lib/siteContent";
import Hero from "@/components/landing/Hero";
import StatsStrip from "@/components/landing/StatsStrip";
import FeaturesSection from "@/components/landing/FeaturesSection";
import ProgramsSection from "@/components/landing/ProgramsSection";
import PersonasSection from "@/components/landing/PersonasSection";
import TestimonialSection from "@/components/landing/TestimonialSection";
import FAQSection from "@/components/landing/FAQSection";
import CTASection from "@/components/landing/CTASection";

export default async function HomePage() {
  const content = await fetchSiteContent();
  return (
    <SiteContentProvider initialData={content}>
      <LandingShell>
        <Hero />
        <ProgramsSection />
        <FeaturesSection />
        <StatsStrip />
        <TestimonialSection />
        <PersonasSection />
        <FAQSection />
        <CTASection />
      </LandingShell>
    </SiteContentProvider>
  );
}
